import AdminIcon from "./icons";
import AuditHistoryLink from "./audit-history-link";
import type { AdminUserRecord } from "lib/admin/types";
import { formatCollectionDate } from "lib/admin/client";
import { getUserStatus, userStatusLabels } from "lib/admin/users";
import styles from "styles/admin.module.css";

export default function UsersTable({
  users,
  onEditFeatures,
  canReadAudit = false,
  onBan,
  canBan,
}: {
  users: AdminUserRecord[];
  onBan?: (user: AdminUserRecord) => void;
  canBan?: (user: AdminUserRecord) => boolean;
  canReadAudit?: boolean;
  onEditFeatures?: (user: AdminUserRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={`${styles.table} ${styles.usersTable}`}>
        <caption className={styles.srOnly}>Usuários do sistema</caption>
        <thead>
          <tr>
            <th scope="col">Usuário</th>
            <th scope="col">Contato</th>
            <th scope="col">Situação</th>
            <th scope="col">Cadastrado em</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const status = getUserStatus(user);
            const name = (
              <span className={styles.userNameRow}>
                <span>{user.username}</span>
                {user.features.includes("dev") && (
                  <span
                    className={styles.devBadge}
                    title="Desenvolvedor"
                    aria-label="Desenvolvedor (DEV)"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="m12 1 3 2 3.6.4 1 3.5L22 10l-1 3.5.3 3.6-3.2 1.7-2.2 2.9-3.5-.8-3.5.8-2.2-2.9L3.5 17l.3-3.6L2 10l2.4-3.1 1-3.5L9 3z"
                      />
                      <path
                        d="m8 12 2.5 2.5L16 9"
                        fill="none"
                        stroke="var(--surface)"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    DEV
                  </span>
                )}
              </span>
            );
            return (
              <tr key={user.id}>
                <td>
                  <div className={styles.userIdentity}>
                    <span className={styles.userAvatar} aria-hidden="true">
                      {user.username.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      {onEditFeatures && status !== "blocked" ? (
                        <button
                          type="button"
                          className={styles.userNameButton}
                          aria-label={`Editar features de ${user.username}${user.features.includes("dev") ? " (DEV)" : ""}`}
                          aria-haspopup="dialog"
                          onClick={() => onEditFeatures(user)}
                        >
                          {name}
                          <span className={styles.userEditHint}>
                            Editar features
                          </span>
                        </button>
                      ) : (
                        <strong>{name}</strong>
                      )}
                      <AuditHistoryLink
                        entity="users"
                        id={user.id}
                        allowed={canReadAudit}
                      />
                      <span className={styles.mobileUserContact}>
                        {user.email}
                        <br />
                        {user.phone || "Telefone não informado"}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div className={styles.userContact}>
                    <span>{user.email}</span>
                    <small>{user.phone || "Telefone não informado"}</small>
                  </div>
                </td>
                <td>
                  <span
                    className={`${styles.statusBadge} ${status === "active" ? styles.activeStatus : status === "blocked" ? styles.blockedStatus : status === "pending" ? styles.pendingStatus : styles.inactiveStatus}`}
                  >
                    <span />
                    {userStatusLabels[status]}
                  </span>
                  {status === "blocked" && user.banned_at && (
                    <small className={styles.userBanDate}>
                      Desde {formatCollectionDate(user.banned_at)}
                    </small>
                  )}
                  {onBan && canBan?.(user) && (
                    <button
                      type="button"
                      className={styles.userBanAction}
                      aria-label={`Banir ${user.username}`}
                      aria-haspopup="dialog"
                      onClick={() => onBan(user)}
                    >
                      <AdminIcon name="ban" />
                      Banir usuário
                    </button>
                  )}
                </td>
                <td>
                  <time dateTime={user.created_at}>
                    {formatCollectionDate(user.created_at)}
                  </time>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
