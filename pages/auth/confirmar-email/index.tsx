import Head from "next/head";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AuthLayout from "components/auth-layout";
import styles from "styles/login.module.css";

export default function ConfirmEmailPage() {
  const [token, setToken] = useState("");
  const [address, setAddress] = useState("");
  const [checking, setChecking] = useState(true);
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [noticeSent, setNoticeSent] = useState(true);
  const lock = useRef(false);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const changed = () => {
      if (lock.current) return;
      setToken("");
      setChecking(true);
      setInvalid(false);
      setAddress("");
      setError("");
      setSuccess(false);
      setRetry((value) => value + 1);
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    async function check() {
      try {
        const response = await fetch("/api/v1/account/email/validate", {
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
        const result = await response.json();
        if (!controller.signal.aborted) {
          setToken(value);
          setAddress(result.new_email);
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Não foi possível verificar o link. Confira sua conexão e tente novamente.",
          );
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void check();
    return () => controller.abort();
  }, [retry]);
  async function confirm() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/account/email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 404) {
        setInvalid(true);
        return;
      }
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.message ?? "Não foi possível confirmar. Tente novamente.",
        );
      setSuccess(true);
      setNoticeSent(result.notice_sent);
      setToken("");
      window.history.replaceState(null, "", window.location.pathname);
    } catch (error) {
      setError(
        error instanceof Error && error.name !== "TimeoutError"
          ? error.message
          : "Não foi possível confirmar. Tente novamente.",
      );
    } finally {
      setBusy(false);
      lock.current = false;
      requestAnimationFrame(() => message.current?.focus());
    }
  }
  return (
    <>
      <Head>
        <title>Confirmar e-mail | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AuthLayout>
        <p className={styles.formEyebrow}>SUA CONTA NO MUSEU FLORA</p>
        <h1>{success ? "E-mail atualizado." : "Confirme seu novo e-mail."}</h1>
        {checking ? (
          <p role="status">Verificando link…</p>
        ) : success ? (
          <div
            className={styles.success}
            ref={message}
            tabIndex={-1}
            role="status"
          >
            <p>
              Seu novo endereço é{" "}
              <strong style={{ overflowWrap: "anywhere" }}>{address}</strong>.
              Entre novamente com ele e sua senha atual.
            </p>
            <p>As sessões anteriores foram encerradas.</p>
            {!noticeSent && (
              <p>
                A alteração foi concluída, mas não foi possível entregar todos
                os avisos por e-mail.
              </p>
            )}
          </div>
        ) : invalid ? (
          <div
            className={styles.error}
            ref={message}
            tabIndex={-1}
            role="alert"
          >
            <p>
              Este link de confirmação é inválido, expirou ou já foi utilizado.
            </p>
            <Link href="/conta">Solicitar outro link em Minha conta</Link>
          </div>
        ) : (
          <>
            {address && (
              <>
                <p className={styles.intro}>
                  Você está confirmando o endereço{" "}
                  <strong style={{ overflowWrap: "anywhere" }}>
                    {address}
                  </strong>
                  .
                </p>
                <p className={styles.sessionNote}>
                  Ao confirmar, este será seu e-mail de acesso. Por segurança,
                  todas as sessões serão encerradas.
                </p>
              </>
            )}
            {error && (
              <div
                className={styles.error}
                ref={message}
                tabIndex={-1}
                role="alert"
              >
                {error}
              </div>
            )}
            <button
              type="button"
              className={`${styles.submit} ${styles.recoverySubmit}`}
              disabled={busy}
              onClick={() =>
                address
                  ? void confirm()
                  : (setChecking(true),
                    setError(""),
                    setRetry((value) => value + 1))
              }
            >
              {busy
                ? "Confirmando…"
                : address
                  ? "Confirmar novo e-mail"
                  : "Tentar verificar novamente"}
            </button>
          </>
        )}
        <nav className={styles.recoveryLinks} aria-label="Opções de acesso">
          <Link href={success ? "/auth/login?retorno=%2Fconta" : "/conta"}>
            {success ? "Entrar com novo e-mail" : "Voltar para Minha conta"}
          </Link>
        </nav>
      </AuthLayout>
    </>
  );
}
