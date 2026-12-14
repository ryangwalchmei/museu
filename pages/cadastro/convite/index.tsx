import Head from "next/head";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { useEffect, useRef, useState, type FormEvent } from "react";
import AuthLayout from "components/auth-layout";
import styles from "styles/login.module.css";

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return { props: {} };
};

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

export default function AcceptInvitationPage() {
  const [invitation, setInvitation] = useState<{
    email: string;
    expires_at: string;
  } | null>(null);
  const [checking, setChecking] = useState(true);
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const token = useRef("");
  const lock = useRef(false);
  const notice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    function changedLink() {
      controller.abort();
      window.location.reload();
    }
    window.addEventListener("hashchange", changedLink);
    async function check() {
      try {
        if (!/^[a-f0-9]{64}$/.test(value)) {
          setInvalid(true);
          return;
        }
        const response = await fetch("/api/v1/user-invitations/validate", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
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
        if (!response.ok) throw new Error("Falha na verificação.");
        const data = await response.json();
        if (
          typeof data.email !== "string" ||
          typeof data.expires_at !== "string" ||
          !Number.isFinite(Date.parse(data.expires_at))
        )
          throw new Error("Resposta inválida.");
        if (controller.signal.aborted) return;
        token.current = value;
        setInvitation({ email: data.email, expires_at: data.expires_at });
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Não foi possível verificar o convite. Confira sua conexão e tente novamente.",
          );
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void check();
    return () => {
      controller.abort();
      window.removeEventListener("hashchange", changedLink);
    };
  }, [retry]);

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => notice.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !invitation || uncertain || success) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (password !== String(data.get("confirmation") ?? "")) {
      showError(
        "As senhas não coincidem. Digite a mesma senha nos dois campos.",
      );
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      showError("A senha é muito longa. Use menos caracteres.");
      return;
    }
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/user-invitations/accept", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.current,
          username: String(data.get("username") ?? "").trim(),
          password,
          cpf: String(data.get("cpf") ?? "").trim(),
          address: String(data.get("address") ?? "").trim(),
          phone: String(data.get("phone") ?? "").trim() || null,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 404) {
        setInvalid(true);
        setInvitation(null);
        return;
      }
      if (response.status >= 500) throw new Error("Resultado não confirmado.");
      const body = await response.json();
      if (!response.ok) {
        showError(
          typeof body.message === "string"
            ? `${body.message} ${typeof body.action === "string" ? body.action : ""}`
            : "Não foi possível concluir o cadastro. Revise os dados e tente novamente.",
        );
        return;
      }
      if (
        response.status !== 201 ||
        typeof body.id !== "string" ||
        typeof body.username !== "string"
      )
        throw new Error("Resposta inválida.");
      form.reset();
      token.current = "";
      setVisible(false);
      setConfirmationVisible(false);
      setSuccess(true);
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
      requestAnimationFrame(() => notice.current?.focus());
    } catch {
      setUncertain(true);
      showError(
        "Não foi possível confirmar o cadastro. Tente entrar com o e-mail e a senha que informou. Se não conseguir, solicite ajuda a quem enviou o convite.",
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Head>
        <title>Concluir cadastro | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AuthLayout>
        <p className={styles.formEyebrow}>CONVITE PARA O MUSEU FLORA</p>
        <h1>
          {success ? "Seu cadastro está pronto." : "Conclua seu cadastro."}
        </h1>
        {success ? (
          <div
            ref={notice}
            tabIndex={-1}
            role="status"
            className={styles.invitationSuccess}
          >
            <p>
              Conta criada com sucesso. Entre com seu e-mail e a senha que você
              definiu.
            </p>
            <Link
              href="/auth/login"
              className={`${styles.submit} ${styles.recoverySubmit}`}
            >
              Ir para o login
            </Link>
          </div>
        ) : invalid ? (
          <div role="alert" className={styles.error}>
            <p>Este convite é inválido, expirou ou já foi utilizado.</p>
            <p>
              Se você já concluiu o cadastro, entre na sua conta. Caso
              contrário, solicite um novo convite a quem enviou este link.
            </p>
          </div>
        ) : (
          <>
            {checking && <p role="status">Verificando convite…</p>}
            {error && (
              <div
                ref={notice}
                tabIndex={-1}
                role="alert"
                className={styles.error}
              >
                {error}
              </div>
            )}
            {!checking && !invitation && (
              <button
                type="button"
                className={`${styles.submit} ${styles.recoverySubmit}`}
                onClick={() => {
                  setError("");
                  setChecking(true);
                  setRetry((value) => value + 1);
                }}
              >
                Verificar convite novamente
              </button>
            )}
            {invitation && (
              <>
                <p className={styles.intro}>
                  Preencha seus dados e escolha sua senha. Os campos com * são
                  obrigatórios.
                </p>
                <form
                  onSubmit={submit}
                  className={styles.invitationForm}
                  aria-busy={pending}
                >
                  <div className={styles.field}>
                    <label htmlFor="invitation-email">E-mail do convite</label>
                    <input
                      id="invitation-email"
                      type="email"
                      value={invitation.email}
                      readOnly
                      aria-describedby="invitation-email-hint"
                    />
                    <p
                      id="invitation-email-hint"
                      className={styles.invitationHint}
                    >
                      Este é o e-mail vinculado ao convite e não pode ser
                      alterado aqui.
                    </p>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-username">
                      Nome de usuário *
                    </label>
                    <input
                      id="invitation-username"
                      name="username"
                      required
                      maxLength={30}
                      pattern="[a-zA-Z0-9_]{1,30}"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={pending || uncertain}
                      aria-describedby="invitation-username-hint"
                    />
                    <p
                      id="invitation-username-hint"
                      className={styles.invitationHint}
                    >
                      Até 30 letras sem acentos, números ou sublinhado (_).
                    </p>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-cpf">CPF *</label>
                    <input
                      id="invitation-cpf"
                      name="cpf"
                      required
                      maxLength={14}
                      inputMode="numeric"
                      disabled={pending || uncertain}
                      placeholder="000.000.000-00"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-address">Endereço *</label>
                    <input
                      id="invitation-address"
                      name="address"
                      required
                      maxLength={2000}
                      autoComplete="street-address"
                      disabled={pending || uncertain}
                      placeholder="Rua, número, bairro, cidade e estado"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-phone">
                      Telefone (opcional)
                    </label>
                    <input
                      id="invitation-phone"
                      name="phone"
                      type="tel"
                      maxLength={30}
                      autoComplete="tel"
                      disabled={pending || uncertain}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-password">Senha *</label>
                    <div className={styles.passwordInput}>
                      <input
                        id="invitation-password"
                        name="password"
                        type={visible ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        maxLength={72}
                        disabled={pending || uncertain}
                        aria-describedby="invitation-password-hint"
                      />
                      <button
                        type="button"
                        className={styles.revealButton}
                        disabled={pending || uncertain}
                        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                        aria-pressed={visible}
                        aria-controls="invitation-password"
                        onClick={() => setVisible((value) => !value)}
                      >
                        <EyeIcon visible={visible} />
                      </button>
                    </div>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="invitation-confirmation">
                      Confirme a senha *
                    </label>
                    <div className={styles.passwordInput}>
                      <input
                        id="invitation-confirmation"
                        name="confirmation"
                        type={confirmationVisible ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        maxLength={72}
                        disabled={pending || uncertain}
                      />
                      <button
                        type="button"
                        className={styles.revealButton}
                        disabled={pending || uncertain}
                        aria-label={
                          confirmationVisible
                            ? "Ocultar confirmação da senha"
                            : "Mostrar confirmação da senha"
                        }
                        aria-pressed={confirmationVisible}
                        aria-controls="invitation-confirmation"
                        onClick={() =>
                          setConfirmationVisible((value) => !value)
                        }
                      >
                        <EyeIcon visible={confirmationVisible} />
                      </button>
                    </div>
                  </div>

                  <p
                    id="invitation-password-hint"
                    className={styles.invitationHint}
                  >
                    Escolha uma senha exclusiva, diferente das usadas em outros
                    serviços.
                  </p>
                  <button
                    type="submit"
                    className={`${styles.submit} ${styles.recoverySubmit}`}
                    disabled={pending || uncertain}
                  >
                    {pending ? "Criando sua conta…" : "Concluir cadastro"}
                  </button>
                </form>
              </>
            )}
          </>
        )}
        {!success && (
          <div className={styles.recoveryLinks}>
            <Link href="/auth/login">Já tenho uma conta</Link>
            {uncertain && (
              <Link href="/auth/recuperar-senha">Recuperar senha</Link>
            )}
          </div>
        )}
      </AuthLayout>
    </>
  );
}
