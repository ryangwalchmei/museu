import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { locationTypeLabels } from "lib/admin/locations";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import LocationDeleteDialog from "components/admin/location-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  LocationEmpty,
  LocationError,
  LocationLoading,
  LocationStats,
  LocationTable,
} from "components/admin/location-ui";
import useLocations from "hooks/use-locations";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, LocationRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:locations");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function LocationsPage(props: AdminPageProps) {
  const { locations, loading, error, reload } = useLocations(props.allowed);
  const router = useRouter();
  const [deletingLocation, setDeletingLocation] =
    useState<LocationRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingLocation(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:locations");
  const filtered = locations.filter(
    (item) =>
      (filter === "all" || item.is_active === (filter === "active")) &&
      (typeFilter === "all" || item.location_type === typeFilter) &&
      normalize(
        `${item.code} ${item.name} ${locationTypeLabels[item.location_type]} ${item.description || ""} ${item.address || ""}`,
      ).includes(normalize(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const active = locations.filter((item) => item.is_active).length;
  const filters = [
    { value: "all", label: "Todas", count: locations.length },
    { value: "active", label: "Ativas", count: active },
    {
      value: "inactive",
      label: "Inativas",
      count: locations.length - active,
    },
  ];
  const created =
    !dismissed && locations.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed && locations.some((item) => item.id === router.query.atualizada);

  return (
    <AdminLayout {...props} title="Localizações" section="locations">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Localizações
          </h1>
          <p>
            Gerencie os espaços de exposição, guarda e conservação do acervo.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/admin/localizacoes/nova"
            className={styles.primaryButton}
          >
            <AdminIcon name="plus" />
            Cadastrar localização
          </Link>
        )}
      </div>
      {deletingLocation && (
        <LocationDeleteDialog
          key={deletingLocation.id}
          location={deletingLocation}
          onCancel={() => setDeletingLocation(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingLocation.name);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Localização “{deletedName}” excluída com sucesso.</span>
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
              ? "Localização atualizada com sucesso."
              : "Localização cadastrada com sucesso."}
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
      <LocationStats locations={locations} loading={loading} failed={!!error} />
      <section className={ui.panel} aria-label="Gerenciar localizações">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar localizações</h2>
            <p>Encontre e consulte as localizações cadastradas.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar localizações"
            title="Atualizar localizações"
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
            aria-label="Filtrar por situação"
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
              aria-label="Buscar localizações"
              placeholder="Buscar por código, nome ou descrição…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className={styles.locationTypeFilter}>
          <label htmlFor="location-type-filter">Tipo de localização</label>
          <select
            id="location-type-filter"
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">Todos os tipos</option>
            {Object.entries(locationTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> localizações{" "}
              {query.trim() || filter !== "all" || typeFilter !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || filter !== "all" || typeFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setFilter("all");
                  setTypeFilter("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <LocationLoading />
        ) : error ? (
          <LocationError message={error} onRetry={reload} />
        ) : !locations.length ? (
          <LocationEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhuma localização encontrada</h2>
            <p>Tente outro termo ou ajuste os filtros de tipo e situação.</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setTypeFilter("all");
                setFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <LocationTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            locations={locations}
            onDelete={
              props.viewer.features.includes("delete:locations")
                ? setDeletingLocation
                : undefined
            }
            canEdit={props.viewer.features.includes("update:locations")}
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
              de <strong>{filtered.length}</strong> localizações
            </p>
            <nav aria-label="Paginação de localizações">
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
