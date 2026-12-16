import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import DocumentDeleteDialog from "components/admin/document-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  DocumentEmpty,
  DocumentError,
  DocumentLoading,
  DocumentStats,
  DocumentTable,
} from "components/admin/document-ui";
import DocumentDetailsDialog from "components/admin/document-details-dialog";
import { accessLevelLabels } from "lib/admin/documents";
import useDocuments from "hooks/use-documents";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, DocumentRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:documents");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function DocumentsPage(props: AdminPageProps) {
  const { documents, loading, error, reload } = useDocuments(props.allowed);
  const router = useRouter();
  const [deletingDocument, setDeletingDocument] =
    useState<DocumentRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingDocument(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [selected, setSelected] = useState<DocumentRecord | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:documents");
  const filtered = documents.filter(
    (item) =>
      (filter === "all" || item.access_level === filter) &&
      normalize(
        `${item.title} ${item.reference_number || ""} ${item.document_type}`,
      ).includes(normalize(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const filters = [
    { value: "all", label: "Todos", count: documents.length },
    ...Object.entries(accessLevelLabels).map(([value, label]) => ({
      value,
      label,
      count: documents.filter((item) => item.access_level === value).length,
    })),
  ];
  const created =
    !dismissed && documents.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed && documents.some((item) => item.id === router.query.atualizado);

  return (
    <AdminLayout {...props} title="Documentos" section="documents">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Documentos
          </h1>
          <p>
            Reúna os documentos que registram a história e a organização do
            acervo.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/documentos/novo" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Cadastrar documento
          </Link>
        )}
      </div>
      {selected && (
        <DocumentDetailsDialog
          item={selected}
          features={props.viewer.features}
          onClose={() => setSelected(null)}
        />
      )}
      {deletingDocument && (
        <DocumentDeleteDialog
          key={deletingDocument.id}
          item={deletingDocument}
          onCancel={() => setDeletingDocument(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingDocument.title);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Documento “{deletedName}” excluído com sucesso.</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Fechar mensagem de exclusão"
            onClick={() => setDeletedName("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      {(created || updated) && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>
            {updated
              ? "Documento atualizado com sucesso."
              : "Documento cadastrado com sucesso."}
          </span>
          <button
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setDismissed(true)}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      <DocumentStats documents={documents} loading={loading} failed={!!error} />
      <section className={ui.panel} aria-label="Gerenciar documentos">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar documentos</h2>
            <p>Encontre e consulte os documentos cadastrados.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar documentos"
            title="Atualizar documentos"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
          <div
            className={styles.filters}
            role="group"
            aria-label="Filtrar por acesso"
          >
            {filters.map((option) => (
              <button
                key={option.value}
                aria-pressed={filter === option.value}
                onClick={() => {
                  setFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
                <span>{loading || error ? "—" : option.count}</span>
              </button>
            ))}
          </div>
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar documentos"
              placeholder="Buscar por título, referência ou tipo…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> documentos{" "}
              {query.trim() || filter !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || filter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setFilter("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <DocumentLoading />
        ) : error ? (
          <DocumentError message={error} onRetry={reload} />
        ) : !documents.length ? (
          <DocumentEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhum documento encontrado</h2>
            <p>Tente outro título ou ajuste o filtro de acesso.</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <DocumentTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            onView={setSelected}
            onDelete={
              props.viewer.features.includes("delete:documents")
                ? setDeletingDocument
                : undefined
            }
            canEdit={props.viewer.features.includes("update:documents")}
            items={items}
          />
        )}
        {!loading && !error && filtered.length > 0 && (
          <div className={styles.pagination}>
            <p aria-live="polite">
              Mostrando{" "}
              <strong>
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)}
              </strong>{" "}
              de <strong>{filtered.length}</strong> documentos
            </p>
            <nav aria-label="Paginação de documentos">
              <button
                className={styles.iconButton}
                aria-label="Página anterior"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <AdminIcon name="back" />
              </button>
              <span>
                Página {currentPage} de {pages}
              </span>
              <button
                className={styles.iconButton}
                aria-label="Próxima página"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                <AdminIcon name="arrow" />
              </button>
            </nav>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
