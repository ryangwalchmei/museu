import { recordSearchTerms } from "lib/admin/option-search";
import { verifyEmbeddedAdminAction } from "lib/admin/client";
import RelationshipPicker from "./relationship-picker";
import { HierarchyExclusionsContext, useAdminFeatures } from "./admin-features";
import { useContext, useId } from "react";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import {
  AdminRequestError,
  isCategoryRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { CategoryRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import useCategories from "hooks/use-categories";
import { getCategoryParentOptions } from "lib/admin/categories";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "category-identity",
    title: "Identificação e descrição",
    description:
      "Defina um código e um nome consistentes para esta classificação.",
  },
  {
    id: "category-hierarchy",
    title: "Hierarquia e disponibilidade",
    description:
      "Posicione a categoria na estrutura do acervo e defina se ela está ativa.",
  },
];

export default function CategoryForm({
  enhanced = false,
  category,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  category?: CategoryRecord;
  initialName?: string;
  onSaved?: (record: CategoryRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const formId = useId();
  const features = useAdminFeatures();
  const exclusions = useContext(HierarchyExclusionsContext);
  const editing = !!category;
  const {
    categories,
    loading,
    error: parentsError,
    reload,
  } = useCategories(features.includes("read:categories"));
  const parentOptions = getCategoryParentOptions(
    categories,
    category?.id,
  ).filter((option) => !exclusions.categories?.includes(option.id));
  const [code, setCode] = useState(category?.code ?? "");
  const [parentId, setParentId] = useState(category?.parent_id ?? "");
  const codeRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [name, setName] = useState(category?.name ?? initialName);
  const [description, setDescription] = useState(category?.description ?? "");
  const [active, setActive] = useState(category?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [errors, setErrors] = useState({ code: "", name: "", description: "" });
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
      code: /^[A-Z0-9-]{1,30}$/.test(code.trim().toUpperCase())
        ? ""
        : "Informe um código com até 30 letras, números ou hífens.",
      name: !cleanName
        ? "Informe o nome da categoria."
        : cleanName.length > 150
          ? "Use até 150 caracteres."
          : "",
      description:
        cleanDescription.length > 1000 ? "Use até 1.000 caracteres." : "",
    };
    setErrors(validation);
    setError("");
    if (validation.code || validation.name || validation.description) {
      (validation.code
        ? codeRef
        : validation.name
          ? nameRef
          : descriptionRef
      ).current?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      await (onSaved ? verifyEmbeddedAdminAction : verifyAdminSession)(
        AbortSignal.timeout(15000),
        editing ? "update:categories" : "create:categories",
      );
      sent = true;
      const response = await fetch(
        category
          ? `/api/v1/categories/${encodeURIComponent(category.id)}`
          : "/api/v1/categories",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: code.trim().toUpperCase(),
            ...(editing && parentId === (category?.parent_id ?? "")
              ? {}
              : { parent_id: parentId || null }),
            name: cleanName,
            description: cleanDescription || null,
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
            ? "Você não tem permissão para atualizar categorias."
            : "Você não tem permissão para cadastrar categorias.",
          403,
        );
      if (response.status === 404)
        throw new AdminRequestError(
          "Esta categoria não está mais disponível. Volte à listagem para consultar as categorias existentes.",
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
      if (!isCategoryRecord(item)) throw new Error();
      if (onSaved) onSaved(item);
      else
        await router.push(
          `/admin/categorias?${editing ? "atualizada" : "criada"}=${encodeURIComponent(item.id)}`,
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
            ? "Não foi possível confirmar a atualização. Consulte a categoria na listagem para verificar se as alterações foram salvas."
            : "Não foi possível confirmar o cadastro. Consulte a listagem antes de tentar novamente para evitar uma categoria duplicada.",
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

  return (
    <HierarchyExclusionsContext
      value={{
        ...exclusions,
        categories: [
          ...(exclusions.categories ?? []),
          ...categories
            .filter(
              (option) =>
                !parentOptions.some((parent) => parent.id === option.id),
            )
            .map((option) => option.id),
          ...(category ? [category.id] : []),
        ],
      }}
    >
      <form
        className={`${styles.panel} ${enhanced ? ui.form : ""}`}
        onSubmit={submit}
        noValidate
        aria-busy={saving}
      >
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <div>
            <h2>Informações da categoria</h2>
            <p>Defina a classificação e a posição desta categoria no acervo.</p>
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
                  <Link href="/admin/categorias">
                    Consultar categorias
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
              <label htmlFor={`${formId}-category-code`}>
                Código <span>*</span>
              </label>
              <input
                ref={codeRef}
                id={`${formId}-category-code`}
                name="code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setErrors((current) => ({ ...current, code: "" }));
                }}
                maxLength={30}
                required
                placeholder="Ex.: CERAMICA"
                disabled={saving || uncertain}
                aria-invalid={!!errors.code}
                aria-describedby={`${formId}-code-hint`}
              />
              <p
                id={`${formId}-code-hint`}
                className={errors.code ? styles.fieldError : undefined}
              >
                {errors.code ||
                  "Código único. Use letras, números e hífens; as letras serão salvas em maiúsculas."}
              </p>
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-category-name`}>
                Nome da categoria <span>*</span>
              </label>
              <input
                ref={nameRef}
                id={`${formId}-category-name`}
                name="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((current) => ({ ...current, name: "" }));
                }}
                maxLength={150}
                placeholder="Ex.: Cerâmica"
                required
                disabled={saving || uncertain}
                aria-invalid={!!errors.name}
                aria-describedby={
                  errors.name ? `${formId}-name-error` : `${formId}-name-hint`
                }
              />
              {errors.name ? (
                <p id={`${formId}-name-error`} className={styles.fieldError}>
                  {errors.name}
                </p>
              ) : (
                <p id={`${formId}-name-hint`}>
                  Use um nome claro que represente esta classificação.
                </p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-category-description`}>
                Descrição
              </label>
              <textarea
                ref={descriptionRef}
                id={`${formId}-category-description`}
                name="description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setErrors((current) => ({ ...current, description: "" }));
                }}
                maxLength={1000}
                rows={6}
                placeholder="Descreva os critérios e os tipos de itens desta categoria…"
                disabled={saving || uncertain}
                aria-invalid={!!errors.description}
                aria-describedby={
                  errors.description
                    ? `${formId}-description-error ${formId}-description-count`
                    : `${formId}-description-hint ${formId}-description-count`
                }
              />
              <div className={styles.fieldMeta}>
                {errors.description ? (
                  <p
                    id={`${formId}-description-error`}
                    className={styles.fieldError}
                  >
                    {errors.description}
                  </p>
                ) : (
                  <p id={`${formId}-description-hint`}>
                    Opcional. Explique quando esta classificação deve ser
                    utilizada.
                  </p>
                )}
                <span id={`${formId}-description-count`}>
                  {description.length}/1.000
                </span>
              </div>
            </div>
          </AdminFormSection>
          <AdminFormSection
            enhanced={enhanced}
            section={editorSections[1]}
            number={2}
          >
            <div className={styles.field}>
              <RelationshipPicker
                resource="categories"
                name="parent_id"
                label="Categoria superior"
                value={parentId}
                onChange={setParentId}
                options={parentOptions.map((option) => ({
                  id: option.id,
                  searchTerms: recordSearchTerms(option),
                  label: `${option.code} · ${option.name}`,
                }))}
                disabled={saving || uncertain}
                ready={
                  features.includes("read:categories") &&
                  !loading &&
                  !parentsError
                }
                placeholder="Pesquisar superior…"
                hint="Opcional. Pesquise um registro ativo ou cadastre um novo."
              />
              <p id={`${formId}-parent-hint`}>
                {loading
                  ? "Carregando categorias…"
                  : "Selecione uma categoria ativa para criar uma subcategoria. A própria categoria e suas descendentes não podem ser selecionadas."}
              </p>
              {parentsError && (
                <div role="alert">
                  <p>{parentsError}</p>
                  <button
                    type="button"
                    className={styles.textLink}
                    onClick={reload}
                  >
                    Tentar novamente
                  </button>
                </div>
              )}
            </div>
            <div className={styles.statusField}>
              <div>
                <label htmlFor={`${formId}-category-active`}>
                  Categoria ativa
                </label>
                <p>
                  Indique se a categoria está disponível para uso na organização
                  do acervo.
                </p>
              </div>
              <input
                className={styles.switch}
                type="checkbox"
                role="switch"
                id={`${formId}-category-active`}
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                disabled={saving || uncertain}
              />
            </div>
          </AdminFormSection>
        </div>
        <div className={styles.formFooter}>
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
            <Link href="/admin/categorias" className={styles.secondaryButton}>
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
                {editing ? "Salvar alterações" : "Cadastrar categoria"}
              </>
            )}
          </button>
        </div>
      </form>
    </HierarchyExclusionsContext>
  );
}
