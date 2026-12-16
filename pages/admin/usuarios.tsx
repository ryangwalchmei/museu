import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { canManageInvitations } from "lib/admin/types";
import { useRef, useState } from "react";
import { useRouter } from "next/router";
import UserUnbanDialog from "components/admin/user-unban-dialog";
import UserBanDialog from "components/admin/user-ban-dialog";
import UserRoleDialog from "components/admin/user-role-dialog";
import { canManageUserRole } from "lib/admin/roles";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import UsersTable from "components/admin/users-table";
import useUsers from "hooks/use-users";
import requireAdmin from "lib/require-admin";
import { type AdminPageProps, type AdminUserRecord } from "lib/admin/types";
import {
  canBanUser,
  canUnbanUser,
  getUserStatus,
  userStatusLabels,
} from "lib/admin/users";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:user:others");
const PAGE_SIZE = 10;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function UsersPage(props: AdminPageProps) {
  const { users, loading, error, reload } = useUsers(props.allowed);
  const router = useRouter();
  const [editingUser, setEditingUser] = useState<AdminUserRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [banningUser, setBanningUser] = useState<AdminUserRecord | null>(null);

  const [unbanningUser, setUnbanningUser] = useState<AdminUserRecord | null>(
    null,
  );

  function refreshAfterUnbanning() {
    setUnbanningUser(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function refreshAfterBanning() {
    setBanningUser(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterEditing() {
    const editingSelf = editingUser?.username === props.viewer.username;
    setEditingUser(null);
    reload();
    if (editingSelf)
      void router.replace("/admin/usuarios").catch(() => router.reload());
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const filtered = users.filter(
    (user) =>
      (status === "all" || getUserStatus(user) === status) &&
      normalize(`${user.username} ${user.email} ${user.phone || ""}`).includes(
        normalize(query.trim()),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const stats = [
    {
      label: "Total de usuários",
      value: users.length,
      detail: "Todos os cadastros",
      icon: "users" as const,
    },
    {
      label: "Usuários ativos",
      value: users.filter((user) => getUserStatus(user) === "active").length,
      detail: "Cadastros com acesso habilitado",
      icon: "check" as const,
    },
    {
      label: "Ativações pendentes",
      value: users.filter((user) => getUserStatus(user) === "pending").length,
      detail: "Aguardando ativação do cadastro",
      icon: "info" as const,
    },
  ];
  function clearFilters() {
    setQuery("");
    setStatus("all");
    setPage(1);
  }
  return (
    <AdminLayout {...props} title="Usuários" section="users">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO DO MUSEU</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Usuários
          </h1>
          <p>Consulte os cadastros e acompanhe quem faz parte do sistema.</p>
        </div>
        {canManageInvitations(props.viewer.features) && (
          <div className={styles.userHeadingActions}>
            <Link href="/admin/convites" className={styles.secondaryButton}>
              Consultar convites
            </Link>
            {props.viewer.features.includes("read:roles") && (
              <Link
                href="/admin/convites/novo"
                className={styles.primaryButton}
              >
                Convidar usuário
              </Link>
            )}
          </div>
        )}
      </div>
      {editingUser && (
        <UserRoleDialog
          key={editingUser.id}
          user={editingUser}
          isSelf={editingUser.username === props.viewer.username}
          onClose={() => setEditingUser(null)}
          onRefresh={refreshAfterEditing}
          onSaved={() => {
            setNotice(
              `Papel e permissões de ${editingUser.username} atualizados com sucesso.`,
            );
            refreshAfterEditing();
          }}
        />
      )}
      {banningUser && (
        <UserBanDialog
          key={banningUser.id}
          user={banningUser}
          onClose={() => setBanningUser(null)}
          onRefresh={refreshAfterBanning}
          onBanned={() => {
            setNotice(
              `${banningUser.username} foi banido. O acesso à conta foi bloqueado.`,
            );
            refreshAfterBanning();
          }}
        />
      )}
      {unbanningUser && (
        <UserUnbanDialog
          key={unbanningUser.id}
          user={unbanningUser}
          onClose={() => setUnbanningUser(null)}
          onRefresh={refreshAfterUnbanning}
          onUnbanned={() => {
            setNotice(
              `O banimento de ${unbanningUser.username} foi desfeito. As demais condições de acesso foram preservadas.`,
            );
            refreshAfterUnbanning();
          }}
        />
      )}
      {notice && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>{notice}</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setNotice("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      <div className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.statCard}>
            <div>
              <span>{stat.label}</span>
              <AdminIcon name={stat.icon} />
            </div>
            <strong>
              {loading || error ? "—" : stat.value.toLocaleString("pt-BR")}
            </strong>
            <small>{stat.detail}</small>
          </div>
        ))}
      </div>
      <section className={ui.panel} aria-label="Gerenciar usuários">
        <div className={styles.panelHeading}>
          <div>
            <h2>Todos os usuários</h2>
            <p>Dados de contato e situação de cada cadastro.</p>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Atualizar usuários"
            title="Atualizar usuários"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
          <div className={styles.userFilters}>
            <label htmlFor="user-status">Situação</label>
            <select
              id="user-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">Todas as situações</option>
              {Object.entries(userStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar usuários"
              placeholder="Buscar por usuário, e-mail ou telefone…"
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
              <strong>{filtered.length}</strong> usuários{" "}
              {query.trim() || status !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || status !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setStatus("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <div className={styles.loading} role="status">
            <span className={styles.spinner} />
            Carregando usuários…
          </div>
        ) : error ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="info" />
            </span>
            <h2>Não foi possível carregar os usuários</h2>
            <p role="alert">{error}</p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={reload}
            >
              <AdminIcon name="refresh" />
              Tentar novamente
            </button>
          </div>
        ) : !users.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="users" />
            </span>
            <h2>Nenhum usuário cadastrado</h2>
            <p>
              Os usuários do sistema aparecerão aqui quando houver cadastros.
            </p>
          </div>
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhum usuário encontrado</h2>
            <p>Tente outra busca ou ajuste o filtro de situação.</p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={clearFilters}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <UsersTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            users={items}
            onUnban={setUnbanningUser}
            canUnban={(target) => canUnbanUser(props.viewer.features, target)}
            onBan={setBanningUser}
            canBan={(target) =>
              canBanUser(props.viewer.features, props.viewer.username, target)
            }
            onEditFeatures={
              canManageUserRole(props.viewer.features)
                ? setEditingUser
                : undefined
            }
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
              de <strong>{filtered.length}</strong> usuários
            </p>
            <nav aria-label="Paginação de usuários">
              <button
                type="button"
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
                type="button"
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
