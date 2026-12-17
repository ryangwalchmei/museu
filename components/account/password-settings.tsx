import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import AdminIcon from "components/admin/icons";
import { accountFetch } from "lib/account";
import styles from "styles/account.module.css";

const fields = [
  {
    name: "current_password",
    label: "Senha atual",
    autocomplete: "current-password",
  },
  { name: "new_password", label: "Nova senha", autocomplete: "new-password" },
  {
    name: "password_confirmation",
    label: "Confirme a nova senha",
    autocomplete: "new-password",
  },
] as const;
type Field = (typeof fields)[number]["name"];

export default function PasswordSettings({
  changedAt,
  hasUnsavedProfile,
  onBusyChange,
  onSuccess,
  onEditProfile,
}: {
  changedAt: string;
  hasUnsavedProfile: boolean;
  onBusyChange: (busy: boolean) => void;
  onSuccess: (noticeSent: boolean) => void;
  onEditProfile: () => void;
}) {
  const [values, setValues] = useState({
    current_password: "",
    new_password: "",
    password_confirmation: "",
  });
  const [visible, setVisible] = useState<Record<Field, boolean>>({
    current_password: false,
    new_password: false,
    password_confirmation: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const lock = useRef(false);
  const confirmation = useRef<HTMLInputElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || hasUnsavedProfile) return;
    setError("");
    if (values.new_password !== values.password_confirmation) {
      setMismatch(true);
      confirmation.current?.focus();
      return;
    }
    if (new TextEncoder().encode(values.new_password).length > 72) {
      setError(
        "A nova senha ficou muito longa. Acentos e símbolos podem reduzir o limite de 72 caracteres.",
      );
      requestAnimationFrame(() => errorMessage.current?.focus());
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const result = await accountFetch<{ notice_sent: boolean }>("/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      setValues({
        current_password: "",
        new_password: "",
        password_confirmation: "",
      });
      onSuccess(result.notice_sent);
    } catch (error) {
      setError(
        error instanceof Error && error.name !== "TimeoutError"
          ? error.message
          : "Não foi possível confirmar a alteração. Tente entrar com a nova senha antes de repetir a operação.",
      );
      requestAnimationFrame(() => errorMessage.current?.focus());
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <>
      <div className={styles.sectionHeading}>
        <h2>Trocar senha</h2>
        <p>Escolha uma senha exclusiva para proteger sua conta.</p>
      </div>
      <div className={styles.readonly}>
        <div className={styles.emailIcon}>
          <AdminIcon name="lock" />
        </div>
        <div>
          <span>Última atualização da senha</span>
          <strong>
            {new Intl.DateTimeFormat("pt-BR", {
              dateStyle: "long",
              timeZone: "America/Fortaleza",
            }).format(new Date(changedAt))}
          </strong>
        </div>
      </div>
      {hasUnsavedProfile && (
        <div className={styles.emailPending}>
          <p>
            Você tem alterações no perfil. Salve ou descarte esses dados antes
            de trocar a senha.
          </p>
          <button
            type="button"
            className={styles.emailLink}
            onClick={onEditProfile}
          >
            Voltar ao perfil
          </button>
        </div>
      )}
      <form onSubmit={submit} className={styles.emailForm} aria-busy={busy}>
        <fieldset
          className={styles.fields}
          disabled={busy || hasUnsavedProfile}
        >
          <legend>Atualizar minha senha</legend>
          {fields.map((field) => (
            <div key={field.name} className={styles.full}>
              <label htmlFor={`change-${field.name}`}>{field.label}</label>
              <div className={styles.passwordRow}>
                <input
                  id={`change-${field.name}`}
                  name={field.name}
                  ref={
                    field.name === "password_confirmation"
                      ? confirmation
                      : undefined
                  }
                  type={visible[field.name] ? "text" : "password"}
                  autoComplete={field.autocomplete}
                  required
                  maxLength={72}
                  value={values[field.name]}
                  aria-invalid={
                    field.name === "password_confirmation" && mismatch
                  }
                  aria-describedby={
                    field.name === "new_password"
                      ? "new-password-hint"
                      : field.name === "password_confirmation" && mismatch
                        ? "password-mismatch"
                        : undefined
                  }
                  onChange={(event) => {
                    setValues((current) => ({
                      ...current,
                      [field.name]: event.target.value,
                    }));
                    setError("");
                    setMismatch(false);
                  }}
                />
                <button
                  type="button"
                  className={styles.revealPassword}
                  aria-label={`${visible[field.name] ? "Ocultar" : "Mostrar"} ${field.name === "password_confirmation" ? "confirmação da senha" : field.label.toLocaleLowerCase("pt-BR")}`}
                  aria-pressed={visible[field.name]}
                  aria-controls={`change-${field.name}`}
                  title={
                    visible[field.name] ? "Ocultar senha" : "Mostrar senha"
                  }
                  onClick={() =>
                    setVisible((current) => ({
                      ...current,
                      [field.name]: !current[field.name],
                    }))
                  }
                >
                  <AdminIcon name={visible[field.name] ? "eyeOff" : "eye"} />
                </button>
              </div>
              {field.name === "current_password" && (
                <Link
                  className={styles.emailLink}
                  href="/auth/recuperar-senha"
                  onNavigate={(event) => {
                    if (busy) event.preventDefault();
                  }}
                >
                  Esqueci minha senha
                </Link>
              )}
              {field.name === "new_password" && (
                <small id="new-password-hint">
                  Use uma senha diferente da atual e das usadas em outros
                  serviços. Até 72 caracteres; acentos e símbolos podem reduzir
                  esse limite.
                </small>
              )}
              {field.name === "password_confirmation" && mismatch && (
                <small
                  className={styles.fieldError}
                  id="password-mismatch"
                  role="alert"
                >
                  As senhas não coincidem. Digite a mesma senha nos dois campos.
                </small>
              )}
            </div>
          ))}
        </fieldset>
        <div className={styles.accessHelp}>
          <AdminIcon name="info" />
          <p>
            Ao salvar, você sairá de todos os dispositivos, incluindo este.
            Links anteriores de recuperação de senha e de troca de e-mail serão
            cancelados. Enviaremos um aviso para o e-mail da conta.
          </p>
        </div>
        {error && (
          <p
            ref={errorMessage}
            tabIndex={-1}
            className={styles.error}
            role="alert"
          >
            <AdminIcon name="info" />
            {error}
          </p>
        )}
        <div className={styles.formFooter}>
          <span>Você precisará entrar novamente.</span>
          <button
            type="submit"
            className={styles.primary}
            disabled={busy || hasUnsavedProfile}
          >
            {busy ? "Alterando senha…" : "Salvar nova senha"}
            <AdminIcon name="check" />
          </button>
        </div>
      </form>
    </>
  );
}
