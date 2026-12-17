import Head from "next/head";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import AuthLayout from "components/auth-layout";
import AdminIcon from "components/admin/icons";
import styles from "styles/login.module.css";

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible ? <path d="m3 3 18 18" /> : null}
    </svg>
  );
}

export default function PasswordRecoveryForm({
  reset = false,
}: {
  reset?: boolean;
}) {
  const [token, setToken] = useState("");
  const [checking, setChecking] = useState(reset);
  const [valid, setValid] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [requestedEmail, setRequestedEmail] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [noticeSent, setNoticeSent] = useState(true);
  const [passwordError, setPasswordError] = useState<
    "mismatch" | "length" | null
  >(null);
  const [visible, setVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const lock = useRef(false);
  const notice = useRef<HTMLDivElement>(null);
  const errorNotice = useRef<HTMLDivElement>(null);
  const linkVersion = useRef(0);

  function focusFeedback() {
    requestAnimationFrame(() =>
      (errorNotice.current ?? notice.current)?.focus(),
    );
  }

  useEffect(() => {
    if (!resendAt) return;
    const timer = setInterval(
      () =>
        setSecondsLeft(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(timer);
  }, [resendAt]);

  useEffect(() => {
    if (!reset) return;
    const controller = new AbortController();
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    async function check() {
      try {
        const response = await fetch("/api/v1/password-resets/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: value }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 404) {
          setInvalid(true);
          return;
        }
        if (!response.ok) throw new Error();
        setToken(value);
        setValid(true);
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Não foi possível verificar o link. Verifique sua conexão e tente novamente.",
          );
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void check();
    return () => controller.abort();
  }, [reset, retry]);

  useEffect(() => {
    if (!reset) return;
    function changedLink() {
      linkVersion.current += 1;
      setToken("");
      setPasswordError(null);
      setVisible(false);
      setConfirmationVisible(false);
      setChecking(true);
      setValid(false);
      setInvalid(false);
      setError("");
      setSuccess("");
      setRetry((value) => value + 1);
    }
    window.addEventListener("hashchange", changedLink);
    return () => window.removeEventListener("hashchange", changedLink);
  }, [reset]);

  async function requestLink(emailAddress: string) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/password-resets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailAddress }),
        signal: AbortSignal.timeout(20000),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(
          response.status === 400 && typeof body.message === "string"
            ? body.message
            : "Não foi possível concluir a solicitação. Tente novamente em alguns instantes.",
        );
        return;
      }
      setRequestedEmail(emailAddress);
      setSuccess(
        "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      );
      setResendAt(Date.now() + 60000);
      setSecondsLeft(60);
    } catch {
      setError(
        "Não foi possível conectar. Verifique sua conexão e tente novamente.",
      );
    } finally {
      lock.current = false;
      setPending(false);
      focusFeedback();
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!reset) {
      await requestLink(String(data.get("email") ?? "").trim());
      return;
    }
    if (!valid || checking) return;
    const version = linkVersion.current;
    const newPassword = String(data.get("password") ?? "");
    const confirmation = String(data.get("password_confirmation") ?? "");
    setError("");
    setPasswordError(null);
    if (newPassword !== confirmation) {
      setPasswordError("mismatch");
      setError(
        "As senhas não coincidem. Digite a mesma senha nos dois campos.",
      );
      (
        form.elements.namedItem("password_confirmation") as HTMLInputElement
      )?.focus();
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setPasswordError("length");
      setError(
        "A senha é muito longa. Use até 72 caracteres; acentos e símbolos podem reduzir esse limite.",
      );
      (form.elements.namedItem("password") as HTMLInputElement)?.focus();
      return;
    }
    lock.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/v1/password-resets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password: newPassword,
          password_confirmation: confirmation,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const body = await response.json();
      if (version !== linkVersion.current) return;
      if (response.status === 404) {
        setInvalid(true);
        setValid(false);
        return;
      }
      if (!response.ok) {
        setError(
          response.status === 400 && typeof body.message === "string"
            ? `${body.message} ${body.action ?? ""}`
            : "Não foi possível concluir a solicitação. Tente novamente em alguns instantes.",
        );
        return;
      }
      form.reset();
      setToken("");
      setNoticeSent(body.notice_sent !== false);
      setSuccess(
        "Sua senha foi redefinida. Todos os acessos anteriores foram encerrados. Entre novamente com sua nova senha.",
      );
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    } catch {
      if (version === linkVersion.current)
        setError(
          "Não foi possível confirmar a alteração. Tente entrar com a nova senha; se não funcionar, tente novamente ou solicite outro link.",
        );
    } finally {
      lock.current = false;
      setPending(false);
      focusFeedback();
    }
  }

  return (
    <>
      <Head>
        <title>
          {`${reset ? "Redefinir senha" : "Recuperar senha"} | Museu Flora`}
        </title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AuthLayout>
        <p className={styles.formEyebrow}>ACESSO AO MUSEU FLORA</p>
        <h1>
          {success
            ? reset
              ? "Senha atualizada."
              : "Confira seu e-mail."
            : invalid
              ? "Este link não está disponível."
              : reset
                ? "Crie uma nova senha."
                : "Esqueceu sua senha?"}
        </h1>
        {error && (
          <div
            id="recovery-error"
            className={styles.error}
            role="alert"
            tabIndex={-1}
            ref={errorNotice}
          >
            {error}
          </div>
        )}
        {success ? (
          <>
            <div
              className={styles.recoveryResult}
              role="status"
              tabIndex={-1}
              ref={notice}
            >
              <AdminIcon name={reset ? "check" : "mail"} />
              <p>{success}</p>
              {!reset && (
                <strong className={styles.recoveryAddress}>
                  {requestedEmail}
                </strong>
              )}
              {!reset && (
                <p>
                  Confira também a caixa de spam. O link vale por 15 minutos e
                  pode ser usado uma única vez.
                </p>
              )}
              {reset && !noticeSent && (
                <p>
                  Não foi possível enviar o aviso de segurança por e-mail. Sua
                  senha já foi alterada.
                </p>
              )}
            </div>
            {reset ? (
              <Link
                href="/auth/login"
                className={`${styles.submit} ${styles.recoverySubmit} ${styles.recoveryPrimaryLink}`}
              >
                Entrar com a nova senha <AdminIcon name="arrow" />
              </Link>
            ) : (
              <div>
                <button
                  type="button"
                  className={`${styles.submit} ${styles.recoverySubmit}`}
                  disabled={pending || secondsLeft > 0}
                  onClick={() => void requestLink(requestedEmail)}
                >
                  {pending
                    ? "Enviando…"
                    : secondsLeft > 0
                      ? `Reenviar em ${secondsLeft}s`
                      : "Reenviar link"}
                </button>
                <button
                  type="button"
                  className={styles.recoveryTextButton}
                  disabled={pending}
                  onClick={() => {
                    setSuccess("");
                    setError("");
                    requestAnimationFrame(() =>
                      document.getElementById("recovery-email")?.focus(),
                    );
                  }}
                >
                  Corrigir e-mail
                </button>
                <p className={styles.sessionNote}>
                  Se já fez várias solicitações e o e-mail não chegou, aguarde
                  15 minutos antes de tentar novamente.
                </p>
              </div>
            )}
          </>
        ) : invalid ? (
          <div className={styles.error} role="alert" tabIndex={-1} ref={notice}>
            <p>
              Este link de recuperação é inválido, expirou ou já foi utilizado.
            </p>
            <Link href="/auth/recuperar-senha">Solicitar um novo link</Link>
          </div>
        ) : (
          <>
            <p className={styles.intro}>
              {reset
                ? "Informe e confirme sua nova senha. Você precisará entrar novamente após a alteração."
                : "Informe o e-mail da sua conta para receber um link de recuperação."}
            </p>
            {checking && <p role="status">Verificando link…</p>}
            {reset && !checking && !valid && (
              <button
                type="button"
                className={`${styles.submit} ${styles.recoverySubmit}`}
                onClick={() => {
                  setError("");
                  setChecking(true);
                  setRetry((value) => value + 1);
                }}
              >
                Tentar verificar novamente
              </button>
            )}
            {(!reset || valid) && (
              <form onSubmit={submit} aria-busy={pending}>
                {reset ? (
                  <>
                    <div className={styles.field}>
                      <label htmlFor="new-password">Nova senha</label>
                      <div className={styles.passwordInput}>
                        <input
                          id="new-password"
                          name="password"
                          type={visible ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          maxLength={72}
                          disabled={pending}
                          aria-invalid={passwordError === "length"}
                          aria-describedby={
                            passwordError === "length"
                              ? "password-hint recovery-error"
                              : "password-hint"
                          }
                          onChange={() => {
                            setPasswordError(null);
                            setError("");
                          }}
                        />
                        <button
                          type="button"
                          className={styles.revealButton}
                          disabled={pending}
                          aria-label={
                            visible
                              ? "Ocultar nova senha"
                              : "Mostrar nova senha"
                          }
                          aria-pressed={visible}
                          aria-controls="new-password"
                          onClick={() => setVisible((value) => !value)}
                        >
                          <EyeIcon visible={visible} />
                        </button>
                      </div>
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="password-confirmation">
                        Confirme a nova senha
                      </label>
                      <div className={styles.passwordInput}>
                        <input
                          id="password-confirmation"
                          name="password_confirmation"
                          aria-invalid={passwordError === "mismatch"}
                          aria-describedby={
                            passwordError === "mismatch"
                              ? "recovery-error"
                              : undefined
                          }
                          onChange={() => {
                            setPasswordError(null);
                            setError("");
                          }}
                          type={confirmationVisible ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          maxLength={72}
                          disabled={pending}
                        />
                        <button
                          type="button"
                          className={styles.revealButton}
                          disabled={pending}
                          aria-label={
                            confirmationVisible
                              ? "Ocultar confirmação da senha"
                              : "Mostrar confirmação da senha"
                          }
                          aria-pressed={confirmationVisible}
                          aria-controls="password-confirmation"
                          onClick={() =>
                            setConfirmationVisible((value) => !value)
                          }
                        >
                          <EyeIcon visible={confirmationVisible} />
                        </button>
                      </div>
                    </div>
                    <p id="password-hint" className={styles.sessionNote}>
                      Use uma senha exclusiva, diferente das usadas em outros
                      serviços. Até 72 caracteres; acentos e símbolos podem
                      reduzir esse limite.
                    </p>
                    <p className={styles.recoverySecurityNote}>
                      Ao redefinir, você sairá de todos os dispositivos. Links
                      anteriores de recuperação e troca de e-mail serão
                      cancelados. Enviaremos um aviso para o e-mail da conta.
                    </p>
                  </>
                ) : (
                  <div className={styles.field}>
                    <label htmlFor="recovery-email">E-mail da conta</label>
                    <input
                      id="recovery-email"
                      name="email"
                      defaultValue={requestedEmail}
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      maxLength={254}
                      disabled={pending}
                      placeholder="seu@email.com"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className={`${styles.submit} ${styles.recoverySubmit}`}
                  disabled={pending}
                >
                  {pending
                    ? "Enviando…"
                    : reset
                      ? "Redefinir senha"
                      : "Enviar link de recuperação"}
                </button>
              </form>
            )}
          </>
        )}
        <nav className={styles.recoveryLinks} aria-label="Opções de acesso">
          {!success || !reset ? (
            <Link
              href="/auth/login"
              onNavigate={(event) => {
                if (pending) event.preventDefault();
              }}
            >
              Voltar para entrar
            </Link>
          ) : null}
          <Link
            href="/"
            onNavigate={(event) => {
              if (pending) event.preventDefault();
            }}
          >
            Ir para o início
          </Link>
          {reset && !success && !invalid && (
            <Link
              href="/auth/recuperar-senha"
              onNavigate={(event) => {
                if (pending) event.preventDefault();
              }}
            >
              Solicitar outro link
            </Link>
          )}
        </nav>
      </AuthLayout>
    </>
  );
}
