import Link from "next/link";
import Head from "next/head";
import { useRouter } from "next/router";
import requireGuest from "lib/require-guest";
import { loginReturnPath } from "lib/login-return";
import AuthLayout from "components/auth-layout";
import { useRef, useState, type FormEvent } from "react";
import styles from "styles/login.module.css";
import loginDevice from "lib/login-device";

export const getServerSideProps = requireGuest;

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

export default function Login() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({ email: "", password: "" });
  const requestInFlight = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;

    const email = emailRef.current?.value.trim() ?? "";
    const password = passwordRef.current?.value ?? "";
    const errors = {
      email: !email
        ? "Informe seu e-mail."
        : !emailRef.current?.validity.valid
          ? "Informe um e-mail válido."
          : "",
      password: password ? "" : "Informe sua senha.",
    };
    setError("");
    setFieldErrors(errors);

    if (errors.email || errors.password) {
      (errors.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    requestInFlight.current = true;
    setPending(true);

    try {
      const device = await loginDevice();
      const response = await fetch("/api/v1/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password, device }),
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        const responseData = await response.json();

        setError(
          responseData.message ??
            "Não foi possível entrar agora. Tente novamente em alguns instantes.",
        );
        return;
      }

      if (passwordRef.current) passwordRef.current.value = "";
      setAuthenticated(true);
      await router.replace(loginReturnPath(router.query.retorno));
    } catch {
      setError(
        "Não foi possível conectar. Verifique sua conexão e tente novamente.",
      );
    } finally {
      requestInFlight.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Head>
        <title>Entrar | Museu Flora</title>
        <meta
          name="description"
          content="Acesse sua conta no Museu Flora. Um espaço para cultivar conhecimento e preservar a nossa história."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <AuthLayout>
        {authenticated ? (
          <div className={styles.success} role="status" aria-live="polite">
            <p className={styles.formEyebrow}>BEM-VINDO AO MUSEU FLORA</p>
            <h1>Que bom ter você aqui.</h1>
            <p>Login realizado com sucesso. Sua sessão está ativa.</p>
          </div>
        ) : (
          <>
            <p className={styles.formEyebrow}>BEM-VINDO DE VOLTA</p>
            <h1>Entre e faça parte.</h1>
            <p className={styles.intro}>
              Acesse sua conta para continuar sua jornada
              <br className={styles.desktopBreak} /> com o Museu Flora.
            </p>

            <form onSubmit={handleSubmit} noValidate aria-busy={pending}>
              <div className={styles.field}>
                <label htmlFor="email">E-mail</label>
                <input
                  ref={emailRef}
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="seu@email.com"
                  required
                  disabled={pending}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? "email-error" : undefined
                  }
                  onChange={() => {
                    setFieldErrors((current) => ({
                      ...current,
                      email: "",
                    }));
                    setError("");
                  }}
                />
                {fieldErrors.email ? (
                  <p className={styles.fieldError} id="email-error">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div className={styles.field}>
                <label htmlFor="password">Senha</label>
                <div className={styles.passwordInput}>
                  <input
                    ref={passwordRef}
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Digite sua senha"
                    required
                    disabled={pending}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password ? "password-error" : undefined
                    }
                    onChange={() => {
                      setFieldErrors((current) => ({
                        ...current,
                        password: "",
                      }));
                      setError("");
                    }}
                  />
                  <button
                    type="button"
                    className={styles.revealButton}
                    aria-label={
                      showPassword ? "Ocultar senha" : "Mostrar senha"
                    }
                    aria-pressed={showPassword}
                    aria-controls="password"
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    <EyeIcon visible={showPassword} />
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p className={styles.fieldError} id="password-error">
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              {error ? (
                <div className={styles.error} role="alert">
                  {error}
                </div>
              ) : null}

              <button
                className={styles.submit}
                type="submit"
                disabled={pending}
              >
                {pending ? (
                  <>
                    <span className={styles.spinner} aria-hidden="true" />{" "}
                    Entrando...
                  </>
                ) : (
                  <>
                    Entrar na minha conta <span aria-hidden="true">↗</span>
                  </>
                )}
              </button>
              <p className={styles.sessionNote} aria-live="polite">
                Seu acesso ao Museu Flora começa aqui.
              </p>
            </form>

            <p className={styles.recoveryLinks}>
              <Link href="/auth/recuperar-senha">Esqueci minha senha</Link>
            </p>
            <details className={styles.help}>
              <summary>
                Precisa de ajuda para acessar?
                <span aria-hidden="true">+</span>
              </summary>
              <p>
                Use o e-mail cadastrado e sua senha. Se ainda não ativou a
                conta, confira o e-mail de ativação, inclusive na caixa de spam.
                Use “Esqueci minha senha” para recuperar seu acesso. Para
                solicitar uma conta, entre em contato com a administração do
                museu.
              </p>
            </details>
          </>
        )}
      </AuthLayout>
    </>
  );
}
