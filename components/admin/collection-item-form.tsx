import { adminReturnPath, savedAdminPath } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { CollectionItemRecord } from "lib/admin/types";
import type { CreateCollectionItemInput } from "models/core/collection-item";
import {
  isCollectionItemRecord,
  cataloguingLabels,
  publicationLabels,
  accessionLabels,
} from "lib/admin/collection-items";
import useCollections from "hooks/use-collections";
import useCategories from "hooks/use-categories";
import useCollectionItems from "hooks/use-collection-items";
import styles from "styles/admin.module.css";

export default function CollectionItemForm({
  item,
  features,
}: {
  item?: CollectionItemRecord;
  features: string[];
}) {
  const router = useRouter();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [showAccessionHelp, setShowAccessionHelp] = useState(false);
  const [publication, setPublication] = useState(
    item?.publication_status ?? "draft",
  );
  const [featured, setFeatured] = useState(item?.is_featured ?? false);
  const canReadCollections = features.includes("read:collections");
  const canReadCategories = features.includes("read:categories");
  const collections = useCollections(canReadCollections);
  const categories = useCategories(canReadCategories);
  const parents = useCollectionItems(
    features.includes("read:collection_items"),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;

    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const input: CreateCollectionItemInput = {
      title: text("title"),
      object_name: text("object_name") || null,
      description: text("description") || null,
      historical_context: text("historical_context") || null,
      provenance_summary: text("provenance_summary") || null,
      production_start_year: text("production_start_year")
        ? Number(text("production_start_year"))
        : null,
      production_end_year: text("production_end_year")
        ? Number(text("production_end_year"))
        : null,
      production_date_description: text("production_date_description") || null,
      production_place: text("production_place") || null,
      inscriptions: text("inscriptions") || null,
      cataloguing_status: text(
        "cataloguing_status",
      ) as CreateCollectionItemInput["cataloguing_status"],
      accession_status: text(
        "accession_status",
      ) as CreateCollectionItemInput["accession_status"],
      publication_status: publication,
      is_featured: featured,
      internal_notes: text("internal_notes") || null,
      is_active: data.has("is_active"),
    };

    if (canReadCollections && !collections.loading && !collections.error)
      input.collection_id = text("collection_id") || null;
    if (canReadCategories && !categories.loading && !categories.error)
      input.category_id = text("category_id") || null;
    if (!parents.loading && !parents.error)
      input.parent_item_id = text("parent_item_id") || null;

    setError("");
    if (
      input.production_start_year != null &&
      input.production_end_year != null &&
      input.production_start_year > input.production_end_year
    ) {
      setError("O ano inicial deve ser menor ou igual ao ano final.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    lock.current = true;
    setSaving(true);
    let sent = false;

    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        item ? "update:collection_items" : "create:collection_items",
      );
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/collection_items/${encodeURIComponent(item.id)}`
          : "/api/v1/collection_items",
        {
          method: item ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(20000),
        },
      );

      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível salvar o item. Confira seus dados e permissões.",
          response.status,
        );
      }

      const saved: unknown = await response.json();
      if (!isCollectionItemRecord(saved)) throw new Error();
      await router.push(
        savedAdminPath(
          "/admin/pecas",
          saved.id,
          router.query.retorno,
          item ? "atualizado" : "criada",
        ),
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }

      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o salvamento. Consulte a listagem antes de tentar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      }

      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <form className={styles.panel} onSubmit={submit} aria-busy={saving}>
      <div className={styles.panelHeading}>
        <h2>Informações do item</h2>
      </div>
      <div className={styles.formBody}>
        <p className={styles.requiredHint}>
          Os campos marcados com * são obrigatórios.
        </p>
        {error && (
          <div
            className={styles.errorNotice}
            role="alert"
            tabIndex={-1}
            ref={errorRef}
          >
            {error}
          </div>
        )}
        <fieldset
          className={styles.itemFieldset}
          disabled={saving || uncertain}
        >
          <legend>Identificação</legend>
          {item && (
            <div className={styles.field}>
              <label htmlFor="item-record-code">Código de registro</label>
              <input
                id="item-record-code"
                value={item.record_code}
                readOnly
                aria-describedby="item-record-code-hint"
              />
              <p id="item-record-code-hint">
                O código é único, permanente e não pode ser alterado.
              </p>
            </div>
          )}
          <TextField
            name="title"
            label="Título *"
            value={item?.title}
            maxLength={255}
            required
          />
          <TextField
            name="object_name"
            label="Nome do objeto"
            value={item?.object_name}
            maxLength={150}
          />
          <div className={styles.field}>
            <label htmlFor="item-collection">Coleção</label>
            <select
              id="item-collection"
              name="collection_id"
              defaultValue={item?.collection_id ?? ""}
              disabled={
                !canReadCollections ||
                collections.loading ||
                !!collections.error
              }
            >
              <option value="">Sem coleção</option>
              {item?.collection_id &&
                !collections.collections.some(
                  (option) => option.id === item.collection_id,
                ) && (
                  <option value={item.collection_id}>
                    Coleção vinculada (indisponível)
                  </option>
                )}
              {collections.collections.map((option) => (
                <option value={option.id} key={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            {!canReadCollections && (
              <p>
                Você não tem acesso à consulta de coleções. O vínculo existente
                será mantido.
              </p>
            )}
            {collections.error && (
              <p role="alert">
                {collections.error}{" "}
                <button type="button" onClick={collections.reload}>
                  Tentar novamente
                </button>
              </p>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="item-category">Categoria</label>
            <select
              id="item-category"
              name="category_id"
              defaultValue={item?.category_id ?? ""}
              disabled={
                !canReadCategories || categories.loading || !!categories.error
              }
            >
              <option value="">Sem categoria</option>
              {item?.category_id &&
                !categories.categories.some(
                  (option) => option.id === item.category_id,
                ) && (
                  <option value={item.category_id}>
                    Categoria vinculada (indisponível)
                  </option>
                )}
              {categories.categories.map((option) => (
                <option value={option.id} key={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            {!canReadCategories && (
              <p>
                Você não tem acesso à consulta de categorias. O vínculo
                existente será mantido.
              </p>
            )}
            {categories.error && (
              <p role="alert">
                {categories.error}{" "}
                <button type="button" onClick={categories.reload}>
                  Tentar novamente
                </button>
              </p>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="item-parent">Item superior</label>
            <select
              id="item-parent"
              name="parent_item_id"
              defaultValue={item?.parent_item_id ?? ""}
              disabled={parents.loading || !!parents.error}
            >
              <option value="">Item independente</option>
              {item?.parent_item_id &&
                !parents.collectionItems.some(
                  (option) => option.id === item.parent_item_id,
                ) && (
                  <option value={item.parent_item_id}>
                    Item vinculado (indisponível)
                  </option>
                )}
              {parents.collectionItems
                .filter((option) => option.id !== item?.id)
                .map((option) => (
                  <option value={option.id} key={option.id}>
                    {option.record_code} — {option.title}
                  </option>
                ))}
            </select>
            <p>Use quando este item for um componente de outro item.</p>
            {parents.error && (
              <p role="alert">
                {parents.error}{" "}
                <button type="button" onClick={parents.reload}>
                  Tentar novamente
                </button>
              </p>
            )}
          </div>
          <TextField
            name="description"
            label="Descrição"
            value={item?.description}
            multiline
          />
        </fieldset>
        <fieldset
          className={styles.itemFieldset}
          disabled={saving || uncertain}
        >
          <legend>História e produção</legend>
          <TextField
            name="historical_context"
            label="Contexto histórico"
            value={item?.historical_context}
            multiline
          />
          <TextField
            name="provenance_summary"
            label="Resumo da procedência"
            value={item?.provenance_summary}
            multiline
          />
          <div className={styles.field}>
            <label htmlFor="item-start">Ano inicial de produção</label>
            <input
              id="item-start"
              name="production_start_year"
              type="number"
              step="1"
              min="-2147483648"
              max="2147483647"
              defaultValue={item?.production_start_year ?? ""}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="item-end">Ano final de produção</label>
            <input
              id="item-end"
              name="production_end_year"
              type="number"
              step="1"
              min="-2147483648"
              max="2147483647"
              defaultValue={item?.production_end_year ?? ""}
            />
          </div>
          <TextField
            name="production_date_description"
            label="Descrição da data de produção"
            value={item?.production_date_description}
          />
          <TextField
            name="production_place"
            label="Local de produção"
            value={item?.production_place}
          />
          <TextField
            name="inscriptions"
            label="Inscrições"
            value={item?.inscriptions}
            multiline
          />
        </fieldset>
        <fieldset
          className={styles.itemFieldset}
          disabled={saving || uncertain}
        >
          <legend>Catalogação e publicação</legend>
          <div className={styles.field}>
            <label htmlFor="item-cataloguing">Catalogação</label>
            <select
              id="item-cataloguing"
              name="cataloguing_status"
              defaultValue={item?.cataloguing_status ?? "minimal"}
            >
              {Object.entries(cataloguingLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <div className={styles.fieldLabelWithHelp}>
              <label htmlFor="item-accession">Incorporação</label>
              <button
                type="button"
                className={styles.fieldHelpButton}
                aria-label="O que significa incorporação?"
                aria-expanded={showAccessionHelp}
                aria-controls="item-accession-help"
                onClick={() => setShowAccessionHelp((current) => !current)}
              >
                ?
              </button>
            </div>
            <p id="item-accession-help" hidden={!showAccessionHelp}>
              Incorporado significa que o item foi formalmente aceito como parte
              do acervo do museu. Se essa aceitação ainda não foi formalizada,
              selecione “Não incorporado”. Cadastrar o item ou publicá-lo no
              site não realiza sua incorporação.
            </p>
            <select
              id="item-accession"
              name="accession_status"
              aria-describedby={
                showAccessionHelp ? "item-accession-help" : undefined
              }
              defaultValue={item?.accession_status ?? "not_accessioned"}
            >
              {Object.entries(accessionLabels)
                .filter(([value]) => value !== "deaccessioned")
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
            <p>A baixa formal não está disponível nesta etapa.</p>
          </div>
          <div className={styles.field}>
            <label htmlFor="item-publication">Publicação</label>
            <select
              id="item-publication"
              value={publication}
              onChange={(event) => {
                const value = event.target.value as "draft" | "published";
                setPublication(value);
                if (value === "draft") setFeatured(false);
              }}
            >
              {Object.entries(publicationLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <p>
              Ao voltar para rascunho, o destaque será removido. O histórico de
              publicação será preservado.
            </p>
          </div>
          <div className={styles.statusField}>
            <label htmlFor="item-featured">Destaque na consulta pública</label>
            <input
              id="item-featured"
              type="checkbox"
              checked={featured}
              disabled={publication !== "published"}
              onChange={(event) => setFeatured(event.target.checked)}
            />
          </div>
          <div className={styles.statusField}>
            <label htmlFor="item-active">Item ativo</label>
            <input
              id="item-active"
              name="is_active"
              type="checkbox"
              defaultChecked={item?.is_active ?? true}
            />
          </div>
          <TextField
            name="internal_notes"
            label="Notas internas"
            value={item?.internal_notes}
            multiline
          />
          <p>As notas internas não são exibidas na consulta pública.</p>
        </fieldset>
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : (
          <Link
            href={adminReturnPath(router.query.retorno, "/admin/pecas")}
            className={styles.secondaryButton}
          >
            {uncertain ? "Consultar itens" : "Cancelar"}
          </Link>
        )}
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={saving || uncertain}
        >
          {saving ? "Salvando…" : item ? "Salvar alterações" : "Cadastrar item"}
        </button>
      </div>
    </form>
  );
}

function TextField({
  name,
  label,
  value,
  maxLength = 2000,
  required = false,
  multiline = false,
}: {
  name: string;
  label: string;
  value?: string | null;
  maxLength?: number;
  required?: boolean;
  multiline?: boolean;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={`item-${name}`}>{label}</label>
      {multiline ? (
        <textarea
          id={`item-${name}`}
          name={name}
          defaultValue={value ?? ""}
          maxLength={maxLength}
          rows={4}
        />
      ) : (
        <input
          id={`item-${name}`}
          name={name}
          defaultValue={value ?? ""}
          maxLength={maxLength}
          required={required}
        />
      )}
    </div>
  );
}
