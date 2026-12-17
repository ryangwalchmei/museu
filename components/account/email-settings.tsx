import { useEffect, useRef, useState, type FormEvent } from "react";
import AdminIcon from "components/admin/icons";
import { accountFetch } from "lib/account";
import styles from "styles/account.module.css";

type Pending = { new_email: string; expires_at: string } | null;

export default function EmailSettings({ email }: { email: string }) {
  const [pending, setPending] = useState<Pending>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(true);
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  const lock = useRef(false);
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    accountFetch<{ pending: Pending }>("/email", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setNow(Date.now());
          setPending(result.pending);
          setEditing(!result.pending);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending]);
  const expired = !!pending && now >= Date.parse(pending.expires_at);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy("send");
    setError("");
    setNotice("");
    try {
      const result = await accountFetch<{ pending: Pending }>("/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_email: newEmail,
          current_password: currentPassword,
        }),
      });
      setNow(Date.now());
      setPending(result.pending);
      setEditing(false);
      setCurrentPassword("");
      setVisible(false);
      setNotice(
        "Link enviado. Confira sua caixa de entrada e a pasta de spam.",
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o link. Tente novamente.",
      );
    } finally {
      setBusy("");
      lock.current = false;
    }
  }
  async function cancel() {
    if (lock.current) return;
    lock.current = true;
    setBusy("cancel");
    setError("");
    setNotice("");
    try {
      await accountFetch("/email", { method: "DELETE" });
      setPending(null);
      setEditing(true);
      setCurrentPassword("");
      setNotice("Solicitação cancelada. Seu e-mail continua o mesmo.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível cancelar. Tente novamente.",
      );
    } finally {
      setBusy("");
      lock.current = false;
    }
  }
  return (
    <>
      <div className={styles.sectionHeading}>
        <h2>E-mail da conta</h2>
        <p>Altere o endereço usado para entrar e receber avisos do museu.</p>
      </div>
      <div className={styles.readonly}>
        <div className={styles.emailIcon}>
          <AdminIcon name="mail" />
        </div>
        <div>
          <span>E-mail atual</span>
          <strong>{email}</strong>
          <small>Continua valendo até você confirmar o novo endereço.</small>
        </div>
      </div>
      {loading ? (
        <p className={styles.emailLoading} role="status">
          Verificando solicitações…
        </p>
      ) : loadError ? (
        <div className={styles.emailBlock}>
          <p className={styles.error} role="alert">
            Não foi possível verificar sua solicitação.
          </p>
          <button
            className={styles.secondary}
            onClick={() => {
              setLoading(true);
              setLoadError(false);
              setRetry((value) => value + 1);
            }}
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          {pending && (
            <div className={styles.emailPending}>
              <span className={styles.emailEyebrow}>
                {expired ? "LINK EXPIRADO" : "AGUARDANDO CONFIRMAÇÃO"}
              </span>
              <h3>{pending.new_email}</h3>
              <p>
                {expired
                  ? "Seu e-mail não foi alterado. Solicite outro link para continuar."
                  : `Abra a mensagem enviada para este endereço e confirme até ${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(pending.expires_at))}.`}
              </p>
              <div className={styles.photoActions}>
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={!!busy}
                  onClick={() => {
                    setNewEmail(pending.new_email);
                    setEditing(true);
                    setError("");
                    setNotice("");
                    requestAnimationFrame(() => emailInput.current?.focus());
                  }}
                >
                  Solicitar outro link
                </button>
                <button
                  type="button"
                  className={styles.textButton}
                  disabled={!!busy}
                  onClick={() => void cancel()}
                >
                  {busy === "cancel" ? "Cancelando…" : "Cancelar solicitação"}
                </button>
              </div>
            </div>
          )}
          {editing && (
            <form
              onSubmit={submit}
              className={styles.emailForm}
              aria-busy={busy === "send"}
            >
              <fieldset className={styles.fields} disabled={!!busy}>
                <legend>
                  {pending
                    ? "Enviar outro link de confirmação"
                    : "Solicitar alteração"}
                </legend>
                <label className={styles.full}>
                  Novo e-mail
                  <input
                    ref={emailInput}
                    type="email"
                    name="new_email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    maxLength={254}
                    placeholder="seu@novoemail.com"
                    value={newEmail}
                    onChange={(event) => {
                      setNewEmail(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                <div className={styles.full}>
                  <label htmlFor="email-current-password">Senha atual</label>
                  <div className={styles.passwordRow}>
                    <input
                      id="email-current-password"
                      name="current_password"
                      autoComplete="current-password"
                      type={visible ? "text" : "password"}
                      required
                      maxLength={72}
                      value={currentPassword}
                      onChange={(event) => {
                        setCurrentPassword(event.target.value);
                        setError("");
                      }}
                    />
                    <button
                      type="button"
                      className={styles.revealPassword}
                      aria-label={
                        visible ? "Ocultar senha atual" : "Mostrar senha atual"
                      }
                      title={visible ? "Ocultar senha" : "Mostrar senha"}
                      aria-pressed={visible}
                      aria-controls="email-current-password"
                      onClick={() => setVisible((value) => !value)}
                    >
                      <AdminIcon name={visible ? "eyeOff" : "eye"} />
                    </button>
                  </div>
                  <small>
                    Precisamos confirmar que é você antes de enviar o link.
                  </small>
                </div>
              </fieldset>
              <div className={styles.accessHelp}>
                <AdminIcon name="info" />
                <p>
                  O link vale por 15 minutos e só pode ser usado uma vez. Após a
                  confirmação, você precisará entrar novamente em todos os
                  dispositivos. Enviaremos um aviso ao e-mail antigo.
                </p>
              </div>
              <div className={styles.formFooter}>
                <span>Confira o endereço antes de enviar.</span>
                <button
                  type="submit"
                  className={styles.primary}
                  disabled={!!busy}
                >
                  {busy === "send" ? "Enviando…" : "Enviar link de confirmação"}
                  <AdminIcon name="arrow" />
                </button>
              </div>
            </form>
          )}
          {error && (
            <p className={styles.error} role="alert">
              <AdminIcon name="info" />
              {error}
            </p>
          )}
          {notice && (
            <p className={styles.notice} role="status">
              <AdminIcon name="check" />
              {notice}
            </p>
          )}
        </>
      )}
    </>
  );
}
