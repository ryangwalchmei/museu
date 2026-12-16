import { verifyEmbeddedAdminAction } from "lib/admin/client";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import {
  AdminRequestError,
  isCollectionRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { CollectionRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
import ui from "styles/collection-create.module.css";

export default function CollectionForm({
  collection,
  guided = false,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  collection?: CollectionRecord;
  guided?: boolean;
  initialName?: string;
  onSaved?: (record: CollectionRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const editing = !!collection;
  const router = useRouter();
  const [name, setName] = useState(collection?.name ?? initialName);
  const [description, setDescription] = useState(collection?.description ?? "");
  const [active, setActive] = useState(collection?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [errors, setErrors] = useState({ name: "", description: "" });
  const lock = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const cleanName = name.trim(),
      cleanDescription = description.trim();
    const validation = {
      name: !cleanName
        ? "Informe o nome da coleção."
        : cleanName.length > 254
          ? "Use até 254 caracteres."
          : "",
      description: !cleanDescription
        ? "Descreva o que compõe esta coleção."
        : cleanDescription.length > 1000
          ? "Use até 1.000 caracteres."
          : "",
    };
    setErrors(validation);
    setError("");
    if (validation.name || validation.description) {
      (validation.name ? nameRef : descriptionRef).current?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      await (onSaved ? verifyEmbeddedAdminAction : verifyAdminSession)(
        AbortSignal.timeout(15000),
        editing ? "update:collections" : "create:collections",
      );
      sent = true;
      const response = await fetch(
        collection
          ? `/api/v1/collections/${encodeURIComponent(collection.id)}`
          : "/api/v1/collections",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            description: cleanDescription,
            is_active: active,
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (response.status === 403)
        throw new AdminRequestError(
          editing
            ? "Você não tem permissão para atualizar coleções."
            : "Você não tem permissão para cadastrar coleções.",
          403,
        );
      if (response.status === 404)
        throw new AdminRequestError(
          "Esta coleção não está mais disponível. Volte à listagem para consultar as coleções existentes.",
          404,
        );
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível salvar. Revise os dados e tente novamente.",
          response.status,
        );
      }
      const item: unknown = await response.json();
      if (!isCollectionRecord(item)) throw new Error();
      if (onSaved) onSaved(item);
      else
        await router.push(
          `/admin/colecoes?${editing ? "atualizada" : "criada"}=${encodeURIComponent(item.id)}`,
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          editing
            ? "Não foi possível confirmar a atualização. Consulte a coleção na listagem para verificar se as alterações foram salvas."
            : "Não foi possível confirmar o cadastro. Consulte a listagem antes de tentar novamente para evitar uma coleção duplicada.",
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
      onBusyChange?.(false);
    }
  }

  const errorNotice = (
    <>
      {error && (
        <div
          ref={errorRef}
          className={styles.errorNotice}
          role="alert"
          tabIndex={-1}
        >
          <AdminIcon name="info" />
          <div>
            {error}
            {uncertain && (
              <Link href="/admin/colecoes">
                Consultar coleções
                <AdminIcon name="arrow" />
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
  const identificationFields = (
    <>
      <div className={styles.field}>
        <label htmlFor="collection-name">
          Nome da coleção <span>*</span>
        </label>
        <input
          ref={nameRef}
          id="collection-name"
          name="name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: "" }));
          }}
          maxLength={254}
          placeholder="Ex.: Ferramentas e ofícios"
          required
          disabled={saving || uncertain}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "name-error" : "name-hint"}
        />
        {errors.name ? (
          <p id="name-error" className={styles.fieldError}>
            {errors.name}
          </p>
        ) : (
          <p id="name-hint">Use um nome claro que represente o conjunto.</p>
        )}
      </div>
      <div className={styles.field}>
        <label htmlFor="collection-description">
          Descrição <span>*</span>
        </label>
        <textarea
          ref={descriptionRef}
          id="collection-description"
          name="description"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            setErrors((current) => ({ ...current, description: "" }));
          }}
          maxLength={1000}
          rows={6}
          placeholder="Descreva os objetos, o contexto e o que conecta esta coleção…"
          required
          disabled={saving || uncertain}
          aria-invalid={!!errors.description}
          aria-describedby={
            errors.description
              ? "description-error description-count"
              : "description-hint description-count"
          }
        />
        <div className={styles.fieldMeta}>
          {errors.description ? (
            <p id="description-error" className={styles.fieldError}>
              {errors.description}
            </p>
          ) : (
            <p id="description-hint">
              Conte o que torna este conjunto significativo para o museu.
            </p>
          )}
          <span id="description-count">{description.length}/1.000</span>
        </div>
      </div>
    </>
  );
  const statusField = (
    <div className={`${styles.statusField} ${guided ? ui.statusField : ""}`}>
      <div>
        <label htmlFor="collection-active">Coleção ativa</label>
        <p>
          {guided
            ? active
              ? "A coleção ficará disponível para uso na organização do acervo."
              : editing
                ? "A coleção ficará inativa e continuará disponível para consulta."
                : "A coleção será criada como inativa e continuará disponível para consulta."
            : "Indique se a coleção está disponível para uso na organização do acervo."}
        </p>
      </div>
      <input
        className={styles.switch}
        type="checkbox"
        role="switch"
        id="collection-active"
        checked={active}
        onChange={(event) => setActive(event.target.checked)}
        disabled={saving || uncertain}
      />
    </div>
  );
  const footerActions = (
    <>
      {onCancel ? (
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={saving}
          onClick={onCancel}
        >
          Cancelar
        </button>
      ) : saving ? (
        <button type="button" className={styles.secondaryButton} disabled>
          Cancelar
        </button>
      ) : (
        <Link href="/admin/colecoes" className={styles.secondaryButton}>
          Cancelar
        </Link>
      )}
      <button
        type="submit"
        className={styles.primaryButton}
        disabled={saving || uncertain}
      >
        {saving ? (
          <>
            <span className={styles.spinner} />
            {editing ? "Salvando…" : "Cadastrando…"}
          </>
        ) : (
          <>
            <AdminIcon name={editing ? "check" : "plus"} />
            {editing ? "Salvar alterações" : "Cadastrar coleção"}
          </>
        )}
      </button>
    </>
  );

  if (guided) {
    return (
      <form className={ui.form} onSubmit={submit} noValidate aria-busy={saving}>
        {errorNotice}
        <section
          className={ui.section}
          id="collection-identification"
          tabIndex={-1}
          aria-labelledby="collection-identification-title"
        >
          <div className={ui.sectionHeading}>
            <span className={ui.sectionNumber} aria-hidden="true">
              01
            </span>
            <div>
              <h2 id="collection-identification-title">Identificação</h2>
              <p>
                {editing
                  ? "Revise o nome e o contexto que identificam este conjunto."
                  : "Apresente o conjunto e o que conecta seus itens."}
              </p>
            </div>
          </div>
          <div className={ui.fields}>
            <p className={ui.requiredHint}>
              Nome e descrição são obrigatórios.
            </p>
            {identificationFields}
          </div>
        </section>
        <section
          className={ui.section}
          id="collection-situation"
          tabIndex={-1}
          aria-labelledby="collection-situation-title"
        >
          <div className={ui.sectionHeading}>
            <span className={ui.sectionNumber} aria-hidden="true">
              02
            </span>
            <div>
              <h2 id="collection-situation-title">Situação</h2>
              <p>Defina a disponibilidade da coleção para a equipe.</p>
            </div>
          </div>
          <div className={ui.situationBody}>
            {statusField}
            <p className={ui.statusSummary} role="status">
              <AdminIcon name={active ? "check" : "pause"} />
              {editing
                ? active
                  ? "Ao salvar, a coleção ficará ativa."
                  : "Ao salvar, a coleção ficará inativa."
                : active
                  ? "Será cadastrada como ativa."
                  : "Será cadastrada como inativa."}
            </p>
          </div>
        </section>
        <div className={ui.footer}>
          <p className={ui.saveHint}>
            <AdminIcon name="info" />
            {editing
              ? "Revise as alterações antes de salvar."
              : "Revise os dados antes de cadastrar."}
          </p>
          <div className={ui.footerActions}>{footerActions}</div>
        </div>
      </form>
    );
  }

  return (
    <form
      className={styles.panel}
      onSubmit={submit}
      noValidate
      aria-busy={saving}
    >
      <div className={styles.panelHeading}>
        <div>
          <h2>Informações da coleção</h2>
          <p>Defina como este conjunto será identificado pela equipe.</p>
        </div>
        <span className={styles.formStep}>
          {editing ? "EDIÇÃO" : "01 / CADASTRO"}
        </span>
      </div>
      <div className={styles.formBody}>
        <p className={styles.requiredHint}>
          Os campos marcados com * são obrigatórios.
        </p>
        {errorNotice}
        {identificationFields}
        {statusField}
      </div>
      <div className={styles.formFooter}>{footerActions}</div>
    </form>
  );
}
