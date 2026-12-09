import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import availableFeatures from "models/authorization/user-features";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { AdminUserRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

const editableFeatures = [...availableFeatures].filter(
  (feature) => feature !== "banned",
);

const parse = (text: string) => [
  ...new Set(text.split(/[,\s]+/).filter(Boolean)),
];

export default function UserFeaturesDialog({
  user,
  isSelf,
  onClose,
  onSaved,
  onRefresh,
}: {
  user: AdminUserRecord;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(user.features.join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const lock = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const features = parse(value);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || needsRefresh) return;
    setError("");
    if (features.includes("banned")) {
      setInvalid(true);
      setError(
        "Use a ação Banir usuário na listagem para registrar o banimento com justificativa.",
      );
      inputRef.current?.focus();
      return;
    }
    const unknown = features.filter(
      (feature) => !availableFeatures.has(feature),
    );
    if (unknown.length) {
      setInvalid(true);
      setError(
        `Features inválidas: ${unknown.join(", ")}. Use as opções disponíveis abaixo.`,
      );
      inputRef.current?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        "update:user:others",
      );
      sent = true;
      const response = await fetch(
        `/api/v1/users/${encodeURIComponent(user.username)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ features }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status === 403)
        throw new AdminRequestError(
          "Você não tem permissão para alterar as features deste usuário.",
          403,
        );
      if (response.status === 404) {
        setNeedsRefresh(true);
        throw new AdminRequestError(
          "Este usuário não está mais disponível. Atualize a listagem antes de continuar.",
          404,
        );
      }
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível salvar as features. Tente novamente.",
          response.status,
        );
      }
      const saved = await response.json();
      if (
        saved?.id !== user.id ||
        !Array.isArray(saved.features) ||
        saved.features.length !== features.length ||
        features.some((feature) => !saved.features.includes(feature))
      )
        throw new Error();
      onSaved();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setNeedsRefresh(true);
        setError(
          "Não foi possível confirmar a atualização. Atualize a listagem e confira as features antes de tentar novamente.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  function changeValue(next: string) {
    setValue(next);
    setInvalid(false);
    setError("");
  }

  return (
    <AdminDialog
      titleId="user-features-title"
      descriptionId="user-features-description"
      initialFocus={inputRef}
      busy={saving}
      onClose={needsRefresh ? onRefresh : onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className={styles.featuresDialogBody}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="users" />
          </span>
          <h2 id="user-features-title">Editar features</h2>
          <p id="user-features-description">
            Permissões de <strong>{user.username}</strong>
          </p>
          <div className={styles.field}>
            <label htmlFor="user-features">Features</label>
            <input
              ref={inputRef}
              id="user-features"
              name="features"
              value={value}
              onChange={(event) => changeValue(event.target.value)}
              placeholder="Ex.: create:session, read:session"
              autoComplete="off"
              spellCheck={false}
              disabled={saving || needsRefresh}
              aria-invalid={invalid}
              aria-describedby={`user-features-hint${error ? " user-features-error" : ""}`}
            />
            <p id="user-features-hint">
              Separe as features por vírgula. Deixe o campo vazio para remover
              todas.
            </p>
          </div>
          {error && (
            <p
              id="user-features-error"
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {error}
            </p>
          )}
          <details className={styles.featureOptions}>
            <summary>Features disponíveis ({editableFeatures.length})</summary>
            <div>
              {editableFeatures.map((feature) => (
                <button
                  key={feature}
                  type="button"
                  aria-pressed={features.includes(feature)}
                  disabled={saving || needsRefresh}
                  onClick={() =>
                    changeValue(
                      (features.includes(feature)
                        ? features.filter((item) => item !== feature)
                        : [...features, feature]
                      ).join(", "),
                    )
                  }
                >
                  {feature}
                </button>
              ))}
            </div>
          </details>
          <p className={styles.featuresHelp}>
            As alterações substituem as features atuais e podem mudar o acesso
            ao sistema e a situação do cadastro.
          </p>
          {isSelf && (
            <p className={styles.featuresHelp}>
              Você está editando sua própria conta. Remover permissões pode
              encerrar seu acesso ao painel.
            </p>
          )}
        </div>
        <div className={styles.featuresDialogFooter}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={needsRefresh ? onRefresh : onClose}
          >
            Cancelar
          </button>
          {needsRefresh ? (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={onRefresh}
            >
              <AdminIcon name="refresh" />
              Atualizar listagem
            </button>
          ) : (
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={saving}
            >
              {saving ? (
                <>
                  <span className={styles.spinner} />
                  Salvando…
                </>
              ) : (
                <>
                  <AdminIcon name="check" />
                  Salvar features
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  );
}
