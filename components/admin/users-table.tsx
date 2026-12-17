import ProfileAvatar from "components/profile-avatar";
import ui from "styles/admin-list-refresh.module.css";
import { formatCollectionDate } from "lib/admin/client";
import type { AdminUserRecord } from "lib/admin/types";
import {
  formatUserPhone,
  getUserStatus,
  unformatUserPhone,
  userStatusLabels,
} from "lib/admin/users";
import styles from "styles/admin.module.css";
import UserActionsMenu from "./user-actions-menu";

export default function UsersTable({
  users,
  onEditFeatures,
  canReadAudit = false,
  onBan,
  canBan,
  onUnban,
  canUnban,
}: {
  users: AdminUserRecord[];
  onUnban?: (user: AdminUserRecord) => void;
  canUnban?: (user: AdminUserRecord) => boolean;
  onBan?: (user: AdminUserRecord) => void;
  canBan?: (user: AdminUserRecord) => boolean;
  canReadAudit?: boolean;
  onEditFeatures?: (user: AdminUserRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Usuários do sistema</caption>
        <thead>
          <tr>
            <th scope="col">Usuário</th>
            <th scope="col">Contato</th>
            <th scope="col">Situação</th>
            <th scope="col">Cadastrado em</th>
            <th scope="col">Ações</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const status = getUserStatus(user);
            const whatsappNumber = unformatUserPhone(user.phone);
            const emailContact = (
              <a
                href={`mailto:${encodeURIComponent(user.email)}`}
                className={styles.userContactLink}
                aria-label={`Enviar e-mail para ${user.email}`}
              >
                {user.email}
              </a>
            );
            const phoneContact = whatsappNumber ? (
              <a
                href={`https://wa.me/${whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.userContactLink}
                aria-label={`Conversar com ${user.username} no WhatsApp (abre em nova aba)`}
                title="Abrir no WhatsApp"
              >
                {formatUserPhone(user.phone)}
              </a>
            ) : (
              formatUserPhone(user.phone)
            );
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
                      <ProfileAvatar
                        username={user.username}
                        avatarUrl={user.avatar_url}
                        userId={user.id}
                      />
                    </span>
                    <div>
                      <strong>{name}</strong>
                    </div>
                  </div>
                </td>
                <td data-label="Contato">
                  <div className={styles.userContact}>
                    <span>{emailContact}</span>
                    <small>{phoneContact}</small>
                  </div>
                </td>
                <td data-label="Situação">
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
                </td>
                <td data-label="Cadastrado em">
                  <time dateTime={user.created_at}>
                    {formatCollectionDate(user.created_at)}
                  </time>
                </td>
                <td data-label="Ações">
                  <UserActionsMenu
                    user={user}
                    canReadAudit={canReadAudit}
                    onEditFeatures={
                      onEditFeatures &&
                      status !== "pending" &&
                      status !== "inactive"
                        ? () => onEditFeatures(user)
                        : undefined
                    }
                    onBan={
                      onBan && canBan?.(user) ? () => onBan(user) : undefined
                    }
                    onUnban={
                      onUnban && canUnban?.(user)
                        ? () => onUnban(user)
                        : undefined
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
