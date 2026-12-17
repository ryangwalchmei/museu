import { useEffect, useRef, useState } from "react";
import AdminIcon from "components/admin/icons";
import { accountFetch, type AccountSession } from "lib/account";
import styles from "styles/account.module.css";
import SessionCard, { sessionDate as date } from "./session-card";

export default function SessionSettings({
  hasUnsavedProfile,
  onBusyChange,
  onSignedOut,
  onEditProfile,
}: {
  hasUnsavedProfile: boolean;
  onBusyChange: (busy: boolean) => void;
  onSignedOut: () => void;
  onEditProfile: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<AccountSession | "all" | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    text: string;
    error?: boolean;
  } | null>(null);
  const lock = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const feedbackElement = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const signsOut = selection === "all" || !!selection?.is_current;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await accountFetch<{ sessions: AccountSession[] }>(
          "/sessions",
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(15000),
            ]),
          },
        );
        if (!controller.signal.aborted) setSessions(result.sessions);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  function refresh() {
    setLoading(true);
    setLoadError(false);
    setFeedback(null);
    setSelection(null);
    setRetry((value) => value + 1);
  }

  function select(value: AccountSession | "all", button: HTMLButtonElement) {
    trigger.current = button;
    setSelection(value);
    setFeedback(null);
    requestAnimationFrame(() => cancelButton.current?.focus());
  }

  async function rename(item: AccountSession, name: string) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setFeedback(null);
    try {
      const result = await accountFetch<{ display_name: string | null }>(
        `/sessions/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ display_name: name }),
        },
      );
      setSessions((current) =>
        current.map((session) =>
          session.id === item.id
            ? { ...session, display_name: result.display_name }
            : session,
        ),
      );
      setFeedback({
        text: result.display_name
          ? "Nome do acesso atualizado."
          : "Nome personalizado removido.",
      });
      return true;
    } catch (error) {
      setFeedback({
        error: true,
        text:
          error instanceof Error && error.name !== "TimeoutError"
            ? error.message
            : "Não foi possível salvar o nome. Tente novamente.",
      });
      requestAnimationFrame(() => feedbackElement.current?.focus());
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function revoke() {
    if (!selection || lock.current || (signsOut && hasUnsavedProfile)) return;
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    setFeedback(null);
    try {
      const result = await accountFetch<{ signed_out: boolean }>(
        selection === "all" ? "/sessions" : `/sessions/${selection.id}`,
        { method: "DELETE" },
      );
      if (result.signed_out) {
        onSignedOut();
      } else {
        setSessions((current) =>
          current.filter(
            (item) => selection !== "all" && item.id !== selection.id,
          ),
        );
        setSelection(null);
        setFeedback({
          text: "Sessão encerrada. Este acesso à sua conta foi revogado.",
        });
        requestAnimationFrame(() => feedbackElement.current?.focus());
      }
    } catch (error) {
      setFeedback({
        error: true,
        text:
          error instanceof Error && error.name !== "TimeoutError"
            ? error.message
            : "Não foi possível confirmar o encerramento. Atualize a lista antes de tentar novamente.",
      });
      setSelection(null);
      requestAnimationFrame(() => feedbackElement.current?.focus());
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div aria-busy={loading || busy}>
      <div className={styles.sectionHeading}>
        <h2>Sessões ativas</h2>
        <p>
          Veja onde sua conta continua conectada e encerre os acessos que não
          usa mais.
        </p>
      </div>
      <div className={styles.sessionToolbar}>
        <span>
          {loading
            ? "Consultando acessos…"
            : loadError
              ? "Consulta indisponível"
              : `${sessions.length} ${sessions.length === 1 ? "sessão ativa" : "sessões ativas"}`}
        </span>
        <button
          type="button"
          className={styles.secondary}
          disabled={loading || busy || !!selection}
          onClick={refresh}
        >
          <AdminIcon name="refresh" /> Atualizar
        </button>
      </div>
      {loading ? (
        <p className={styles.emailLoading} role="status">
          Carregando sessões…
        </p>
      ) : loadError ? (
        <p className={styles.error} role="alert">
          Não foi possível carregar suas sessões. Use “Atualizar” para tentar
          novamente.
        </p>
      ) : (
        <>
          <ul className={styles.sessionList} aria-label="Sessões ativas">
            {sessions.map((item) => (
              <SessionCard
                key={item.id}
                item={item}
                now={now}
                disabled={busy || !!selection}
                preventSignOut={item.is_current && hasUnsavedProfile}
                onRevoke={(button) => select(item, button)}
                onRename={(name) => rename(item, name)}
              />
            ))}
          </ul>
          {!sessions.length && (
            <p className={styles.emailLoading}>
              Nenhuma sessão ativa encontrada. Atualize a página para verificar
              seu acesso.
            </p>
          )}
          {hasUnsavedProfile && (
            <div className={styles.emailPending}>
              <p>
                Salve ou descarte as alterações do perfil antes de sair desta
                sessão ou de todos os dispositivos.
              </p>
              <button
                type="button"
                className={styles.emailLink}
                disabled={busy}
                onClick={onEditProfile}
              >
                Voltar ao perfil
              </button>
            </div>
          )}
          <div className={styles.sessionSignout}>
            <div>
              <h3>Sair de todos os dispositivos</h3>
              <p>Encerra todos os acessos à sua conta, incluindo este.</p>
            </div>
            <button
              type="button"
              className={`${styles.secondary} ${styles.dangerButton}`}
              disabled={
                busy || !!selection || hasUnsavedProfile || !sessions.length
              }
              onClick={(event) => select("all", event.currentTarget)}
            >
              Sair de todos
            </button>
          </div>
        </>
      )}
      {selection && (
        <section
          className={styles.sessionConfirmation}
          aria-labelledby="session-confirm-title"
        >
          <h3 id="session-confirm-title">
            {selection === "all"
              ? "Sair de todos os dispositivos?"
              : selection.is_current
                ? "Sair desta sessão?"
                : "Encerrar este acesso?"}
          </h3>
          <p>
            {selection === "all"
              ? "Você precisará entrar novamente em todos os dispositivos para continuar."
              : selection.is_current
                ? "Você precisará entrar novamente para continuar neste navegador."
                : `O acesso iniciado em ${date(selection.created_at)} será encerrado. Sua sessão atual continuará ativa.`}
          </p>
          <div className={styles.formActions}>
            <button
              type="button"
              ref={cancelButton}
              className={styles.secondary}
              disabled={busy}
              onClick={() => {
                setSelection(null);
                requestAnimationFrame(() => trigger.current?.focus());
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={`${styles.secondary} ${styles.dangerButton}`}
              disabled={busy}
              onClick={() => void revoke()}
            >
              {busy ? "Encerrando…" : "Confirmar encerramento"}
            </button>
          </div>
        </section>
      )}
      {feedback && (
        <p
          ref={feedbackElement}
          tabIndex={-1}
          className={feedback.error ? styles.error : styles.notice}
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      )}
      <div className={styles.accessHelp}>
        <AdminIcon name="info" />
        <p>
          Cada entrada representa um login ainda válido, mesmo que o navegador
          esteja fechado. A última atividade é aproximada e atualizada durante o
          uso do site. Se não reconhecer um acesso, encerre-o e troque sua
          senha.
        </p>
      </div>
    </div>
  );
}
