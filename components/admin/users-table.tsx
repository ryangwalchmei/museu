import type { AdminUserRecord } from "lib/admin/types";
import { formatCollectionDate } from "lib/admin/client";
import { getUserStatus, userStatusLabels } from "lib/admin/users";
import styles from "styles/admin.module.css";

export default function UsersTable({
  users,
  onEditFeatures,
}: {
  users: AdminUserRecord[];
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
            return (
              <tr key={user.id}>
                <td>
                  <div className={styles.userIdentity}>
                    <span className={styles.userAvatar} aria-hidden="true">
                      {user.username.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      {onEditFeatures ? (
                        <button
                          type="button"
                          className={styles.userNameButton}
                          aria-label={`Editar features de ${user.username}`}
                          aria-haspopup="dialog"
                          onClick={() => onEditFeatures(user)}
                        >
                          {user.username}
                          <span className={styles.userEditHint}>
                            Editar features
                          </span>
                        </button>
                      ) : (
                        <strong>{user.username}</strong>
                      )}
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
