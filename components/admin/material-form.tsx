import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import {
  AdminRequestError,
  isMaterialRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { MaterialRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import { isMaterialReferenceUri } from "lib/admin/materials";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "material-identity",
    title: "Nome e características",
    description:
      "Padronize o termo e descreva as características que ajudam a reconhecer o material.",
  },
  {
    id: "material-reference-section",
    title: "Referência e disponibilidade",
    description:
      "Acrescente uma fonte de consulta e defina a disponibilidade para uso no acervo.",
  },
];

export default function MaterialForm({
  enhanced = false,
  material,
}: {
  enhanced?: boolean;
  material?: MaterialRecord;
}) {
  const editing = !!material;
  const [referenceUri, setReferenceUri] = useState(
    material?.reference_uri ?? "",
  );
  const referenceRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [name, setName] = useState(material?.name ?? "");
  const [description, setDescription] = useState(material?.description ?? "");
  const [active, setActive] = useState(material?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [errors, setErrors] = useState({
    name: "",
    description: "",
    reference_uri: "",
  });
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
      reference_uri:
        referenceUri.trim() && !isMaterialReferenceUri(referenceUri)
          ? "Informe uma URL HTTP ou HTTPS válida, sem espaços nem credenciais, com até 2.048 caracteres."
          : "",
      name: !cleanName
        ? "Informe o nome do material."
        : cleanName.length > 255
          ? "Use até 255 caracteres."
          : "",
      description:
        cleanDescription.length > 2000 ? "Use até 2.000 caracteres." : "",
    };
    setErrors(validation);
    setError("");
    if (validation.name || validation.description || validation.reference_uri) {
      (validation.name
        ? nameRef
        : validation.description
          ? descriptionRef
          : referenceRef
      ).current?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        editing ? "update:materials" : "create:materials",
      );
      sent = true;
      const response = await fetch(
        material
          ? `/api/v1/materials/${encodeURIComponent(material.id)}`
          : "/api/v1/materials",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            description: cleanDescription || null,
            reference_uri: referenceUri.trim() || null,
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
            ? "Você não tem permissão para atualizar materiais."
            : "Você não tem permissão para cadastrar materiais.",
          403,
        );
      if (response.status === 404)
        throw new AdminRequestError(
          "Este material não está mais disponível. Volte à listagem para consultar os materiais existentes.",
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
      if (!isMaterialRecord(item)) throw new Error();
      await router.push(
        `/admin/materiais?${editing ? "atualizado" : "criada"}=${encodeURIComponent(item.id)}`,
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
            ? "Não foi possível confirmar a atualização. Consulte o material na listagem para verificar se as alterações foram salvas."
            : "Não foi possível confirmar o cadastro. Consulte a listagem antes de tentar novamente para evitar um material duplicado.",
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

  return (
    <form
      className={`${styles.panel} ${enhanced ? ui.form : ""}`}
      onSubmit={submit}
      noValidate
      aria-busy={saving}
    >
      <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
        <div>
          <h2>Informações do material</h2>
          <p>Padronize o nome e documente as características deste material.</p>
        </div>
        <span className={styles.formStep}>
          {editing ? "EDIÇÃO" : "01 / CADASTRO"}
        </span>
      </div>
      <div className={enhanced ? ui.formBody : styles.formBody}>
        <p className={styles.requiredHint}>
          Os campos marcados com * são obrigatórios.
        </p>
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
                <Link href="/admin/materiais">
                  Consultar materiais
                  <AdminIcon name="arrow" />
                </Link>
              )}
            </div>
          </div>
        )}
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[0]}
          number={1}
        >
          <div className={styles.field}>
            <label htmlFor="material-name">
              Nome do material <span>*</span>
            </label>
            <input
              ref={nameRef}
              id="material-name"
              name="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: "" }));
              }}
              maxLength={255}
              placeholder="Ex.: Madeira"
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
              <p id="name-hint">
                Use um nome claro e único, como madeira, bronze ou cerâmica.
              </p>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="material-description">Descrição</label>
            <textarea
              ref={descriptionRef}
              id="material-description"
              name="description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                setErrors((current) => ({ ...current, description: "" }));
              }}
              maxLength={2000}
              rows={6}
              placeholder="Descreva as características e os critérios de identificação do material…"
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
                  Opcional. Registre informações que ajudem na identificação do
                  material.
                </p>
              )}
              <span id="description-count">{description.length}/2.000</span>
            </div>
          </div>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[1]}
          number={2}
        >
          <div className={styles.field}>
            <label htmlFor="material-reference">Link de referência</label>
            <input
              ref={referenceRef}
              id="material-reference"
              name="reference_uri"
              type="url"
              maxLength={2048}
              placeholder="https://..."
              value={referenceUri}
              disabled={saving || uncertain}
              onChange={(event) => {
                setReferenceUri(event.target.value);
                setErrors((current) => ({ ...current, reference_uri: "" }));
              }}
              aria-invalid={!!errors.reference_uri}
              aria-describedby="reference-hint"
            />
            <p
              id="reference-hint"
              className={errors.reference_uri ? styles.fieldError : undefined}
            >
              {errors.reference_uri ||
                "Opcional. Informe uma fonte ou vocabulário de referência com endereço HTTP ou HTTPS."}
            </p>
          </div>
          <div className={styles.statusField}>
            <div>
              <label htmlFor="material-active">Material ativo</label>
              <p>
                Indique se o material está disponível para uso na organização do
                acervo.
              </p>
            </div>
            <input
              className={styles.switch}
              type="checkbox"
              role="switch"
              id="material-active"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              disabled={saving || uncertain}
            />
          </div>
        </AdminFormSection>
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : (
          <Link href="/admin/materiais" className={styles.secondaryButton}>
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
              {editing ? "Salvar alterações" : "Cadastrar material"}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
