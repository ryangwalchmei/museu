import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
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
import ui from "styles/item-create.module.css";
import AdminIcon from "./icons";

export default function CollectionItemForm({
  item,
  features,
  guided = false,
}: {
  item?: CollectionItemRecord;
  features: string[];
  guided?: boolean;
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
  const [active, setActive] = useState(item?.is_active ?? true);
  const [featured, setFeatured] = useState(item?.is_featured ?? false);
  const canReadCollections = features.includes("read:collections");
  const canReadCategories = features.includes("read:categories");
  const collections = useCollections(canReadCollections);
  const categories = useCategories(canReadCategories);
  const parents = useCollectionItems(
    features.includes("read:collection_items"),
  );

  const [relations, setRelations] = useState({
    collection_id: item?.collection_id ?? "",
    category_id: item?.category_id ?? "",
    parent_item_id: item?.parent_item_id ?? "",
  });
  const [touchedRelations, setTouchedRelations] = useState<
    Record<string, boolean>
  >({});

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

    if (
      touchedRelations.collection_id ||
      (canReadCollections && !collections.loading && !collections.error)
    )
      input.collection_id = text("collection_id") || null;
    if (
      touchedRelations.category_id ||
      (canReadCategories && !categories.loading && !categories.error)
    )
      input.category_id = text("category_id") || null;
    if (
      touchedRelations.parent_item_id ||
      (features.includes("read:collection_items") &&
        !parents.loading &&
        !parents.error)
    )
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
    <form
      className={guided ? ui.form : styles.panel}
      onSubmit={submit}
      aria-busy={saving}
    >
      {!guided && (
        <div className={styles.panelHeading}>
          <h2>Informações do item</h2>
        </div>
      )}
      <div className={guided ? ui.formBody : styles.formBody}>
        {!guided && (
          <p className={styles.requiredHint}>
            Os campos marcados com * são obrigatórios.
          </p>
        )}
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
          className={guided ? ui.section : styles.itemFieldset}
          id={guided ? "item-identification" : undefined}
          disabled={saving || uncertain}
          tabIndex={guided ? -1 : undefined}
        >
          <legend>
            {guided && <span className={ui.sectionNumber}>01</span>}
            Identificação
          </legend>
          {guided && (
            <p className={ui.sectionDescription}>
              {item
                ? "Revise o título, a descrição e os vínculos do item. O código de registro permanece o mesmo."
                : "Dê um nome ao item e organize seu lugar no acervo. Apenas o título é obrigatório."}
            </p>
          )}
          {item && (
            <div className={`${styles.field} ${guided ? ui.wide : ""}`}>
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
            wide={guided}
            hint={
              guided
                ? "Use um nome que ajude a reconhecer o item, como “Vaso cerâmico com pintura floral”."
                : undefined
            }
            label="Título *"
            value={item?.title}
            maxLength={255}
            required
          />
          <TextField
            name="object_name"
            wide={guided}
            hint={
              guided
                ? "Tipo de objeto, como vaso, fotografia ou ferramenta."
                : undefined
            }
            label="Nome do objeto"
            value={item?.object_name}
            maxLength={150}
          />
          <div className={styles.field}>
            <RelationshipPicker
              resource="collections"
              features={features}
              name="collection_id"
              label="Coleção"
              hint="Pesquise uma coleção ou cadastre uma nova."
              placeholder="Pesquisar…"
              value={relations.collection_id}
              options={collections.collections.map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: option.name,
              }))}
              ready={
                canReadCollections && !collections.loading && !collections.error
              }
              disabled={saving || uncertain}
              onTouched={() =>
                setTouchedRelations((current) => ({
                  ...current,
                  collection_id: true,
                }))
              }
              onChange={(value) =>
                setRelations((current) => ({
                  ...current,
                  collection_id: value,
                }))
              }
            />
            {!canReadCollections && (
              <p>
                {guided && !item
                  ? "Sua conta não pode consultar coleções. Você pode cadastrar o item sem esse vínculo."
                  : "Você não tem acesso à consulta de coleções. O vínculo existente será mantido."}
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
            <RelationshipPicker
              resource="categories"
              features={features}
              name="category_id"
              label="Categoria"
              hint="Pesquise uma categoria ou cadastre uma nova."
              placeholder="Pesquisar…"
              value={relations.category_id}
              options={categories.categories.map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: `${option.code} · ${option.name}`,
              }))}
              ready={
                canReadCategories && !categories.loading && !categories.error
              }
              disabled={saving || uncertain}
              onTouched={() =>
                setTouchedRelations((current) => ({
                  ...current,
                  category_id: true,
                }))
              }
              onChange={(value) =>
                setRelations((current) => ({ ...current, category_id: value }))
              }
            />
            {!canReadCategories && (
              <p>
                {guided && !item
                  ? "Sua conta não pode consultar categorias. Você pode cadastrar o item sem esse vínculo."
                  : "Você não tem acesso à consulta de categorias. O vínculo existente será mantido."}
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
          <div className={`${styles.field} ${guided ? ui.wide : ""}`}>
            <RelationshipPicker
              resource="collection_items"
              features={features}
              name="parent_item_id"
              label="Item superior"
              hint="Opcional. Use quando este item fizer parte de outro item."
              placeholder="Pesquisar…"
              value={relations.parent_item_id}
              options={parents.collectionItems
                .filter((option) => option.id !== item?.id)
                .map((option) => ({
                  id: option.id,
                  searchTerms: recordSearchTerms(option),
                  label: `${option.record_code} · ${option.title}`,
                }))}
              ready={
                features.includes("read:collection_items") &&
                !parents.loading &&
                !parents.error
              }
              disabled={saving || uncertain}
              onTouched={() =>
                setTouchedRelations((current) => ({
                  ...current,
                  parent_item_id: true,
                }))
              }
              onChange={(value) =>
                setRelations((current) => ({
                  ...current,
                  parent_item_id: value,
                }))
              }
            />
            <p>
              {guided && !features.includes("read:collection_items")
                ? item
                  ? "Sua conta não pode consultar outros itens. O vínculo existente será mantido."
                  : "Sua conta não pode consultar outros itens. O cadastro será feito como item independente."
                : "Use quando este item for um componente de outro item."}
            </p>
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
            wide={guided}
            hint={
              guided
                ? "Descreva a aparência, os materiais e as características do item."
                : undefined
            }
            label="Descrição"
            value={item?.description}
            multiline
          />
        </fieldset>
        <fieldset
          className={guided ? ui.section : styles.itemFieldset}
          id={guided ? "item-history" : undefined}
          disabled={saving || uncertain}
          tabIndex={guided ? -1 : undefined}
        >
          <legend>
            {guided && <span className={ui.sectionNumber}>02</span>}História e
            produção
          </legend>
          {guided && (
            <p className={ui.sectionDescription}>
              Registre o que se sabe sobre a trajetória do item. Deixe em branco
              o que ainda precisa ser pesquisado.
            </p>
          )}
          <TextField
            name="historical_context"
            wide={guided}
            hint={
              guided
                ? "Conte a relação do item com pessoas, acontecimentos ou práticas culturais."
                : undefined
            }
            label="Contexto histórico"
            value={item?.historical_context}
            multiline
          />
          <TextField
            name="provenance_summary"
            wide={guided}
            hint={
              guided
                ? "Informe de onde veio o item e o que se sabe sobre sua trajetória."
                : undefined
            }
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
            hint={
              guided
                ? "Ex.: primeira metade do século XX ou cerca de 1940."
                : undefined
            }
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
            wide={guided}
            hint={
              guided
                ? "Transcreva marcas, assinaturas, dedicatórias ou outros textos presentes no item."
                : undefined
            }
            label="Inscrições"
            value={item?.inscriptions}
            multiline
          />
        </fieldset>
        <fieldset
          className={guided ? ui.section : styles.itemFieldset}
          id={guided ? "item-publication-section" : undefined}
          disabled={saving || uncertain}
          tabIndex={guided ? -1 : undefined}
        >
          <legend>
            {guided && <span className={ui.sectionNumber}>03</span>}Catalogação
            e publicação
          </legend>
          {guided && (
            <p className={ui.sectionDescription}>
              Defina o estágio do registro e quem poderá consultar o item.
            </p>
          )}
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
                className={`${styles.fieldHelpButton} ${guided ? ui.helpButton : ""}`}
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
          <div className={`${styles.field} ${guided ? ui.wide : ""}`}>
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
              {guided && !item
                ? "Mantenha em rascunho enquanto prepara as informações para os visitantes."
                : "Ao voltar para rascunho, o destaque será removido. O histórico de publicação será preservado."}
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
              onChange={(event) => setActive(event.target.checked)}
              aria-describedby={guided ? "item-visibility-hint" : undefined}
            />
          </div>
          {guided && (
            <div
              className={ui.visibility}
              id="item-visibility-hint"
              role="status"
            >
              <AdminIcon
                name={publication === "published" && active ? "check" : "lock"}
              />
              <div>
                <strong>
                  {publication === "published" && active
                    ? "Visível para visitantes"
                    : "Acesso restrito à equipe"}
                </strong>
                <p>
                  {!active
                    ? "Enquanto estiver inativo, o item não aparecerá na consulta pública, mesmo que esteja publicado."
                    : publication === "draft"
                      ? "O rascunho só pode ser consultado por pessoas da equipe com login e permissão."
                      : item
                        ? "Ao salvar, estas informações poderão ser consultadas sem login. As notas internas continuam restritas."
                        : "Ao cadastrar, o item poderá ser consultado sem login. As notas internas continuam restritas."}
                </p>
              </div>
            </div>
          )}
          <TextField
            name="internal_notes"
            wide={guided}
            hint={
              guided
                ? "Estas observações ficam restritas à equipe com acesso ao item."
                : undefined
            }
            label="Notas internas"
            value={item?.internal_notes}
            multiline
          />
          {!guided && (
            <p>As notas internas não são exibidas na consulta pública.</p>
          )}
        </fieldset>
      </div>
      <div className={guided ? ui.footer : styles.formFooter}>
        {guided && (
          <div className={ui.saveHint}>
            <AdminIcon
              name={publication === "published" && active ? "check" : "lock"}
            />
            <span>
              {uncertain
                ? item
                  ? "Confira as alterações na listagem"
                  : "Confirme o cadastro na listagem"
                : item
                  ? !active
                    ? "Ao salvar: item inativo"
                    : publication === "draft"
                      ? "Ao salvar: acesso restrito"
                      : "Ao salvar: acesso público"
                  : publication === "draft"
                    ? "Novo item em rascunho"
                    : active
                      ? "Novo item público"
                      : "Novo item inativo"}
            </span>
          </div>
        )}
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
  hint,
  wide = false,
}: {
  name: string;
  label: string;
  value?: string | null;
  maxLength?: number;
  required?: boolean;
  multiline?: boolean;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <div className={`${styles.field} ${wide ? ui.wide : ""}`}>
      <label htmlFor={`item-${name}`}>{label}</label>
      {multiline ? (
        <textarea
          id={`item-${name}`}
          name={name}
          aria-describedby={hint ? `item-${name}-hint` : undefined}
          defaultValue={value ?? ""}
          maxLength={maxLength}
          rows={4}
        />
      ) : (
        <input
          id={`item-${name}`}
          name={name}
          aria-describedby={hint ? `item-${name}-hint` : undefined}
          defaultValue={value ?? ""}
          maxLength={maxLength}
          required={required}
        />
      )}
      {hint && <p id={`item-${name}-hint`}>{hint}</p>}
    </div>
  );
}
