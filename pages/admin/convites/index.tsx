import AdminIcon from "components/admin/icons";
import ui from "styles/admin-list-refresh.module.css";
import access from "styles/admin-access.module.css";
import InvitationPermissionChanges from "components/admin/invitation-permission-changes";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import InvitationActionDialog from "components/admin/invitation-action-dialog";
import useInvitations from "hooks/use-invitations";
import useRoles from "hooks/use-roles";
import { invitationStatus, type InvitationRecord } from "lib/admin/invitations";
import { formatCollectionDate } from "lib/admin/client";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:user");

export default function InvitationsPage(props: AdminPageProps) {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const { items, hasNext, loading, error, reload } = useInvitations(
    props.allowed,
    page,
  );
  const canReadRoles = props.viewer.features.includes("read:roles");
  const { roles } = useRoles(props.allowed && canReadRoles);
  const [selection, setSelection] = useState<{
    invitation: InvitationRecord;
    action: "resend" | "revoke";
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  function complete(message: string) {
    setSelection(null);
    setNotice(message);
    reload();
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <AdminLayout {...props} title="Convites" section="invitations">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO</p>
          <h1 ref={heading} tabIndex={-1}>
            Convites
          </h1>
          <p>
            Acompanhe os acessos enviados à equipe. O usuário define a própria
            senha ao aceitar o convite.
          </p>
        </div>
        {canReadRoles && (
          <Link href="/admin/convites/novo" className={styles.primaryButton}>
            Convidar usuário
          </Link>
        )}
      </div>
      {(notice || router.query.sent === "1") && (
        <p role="status" className={styles.successNotice}>
          {notice || "Convite enviado por e-mail."}
        </p>
      )}
      {selection && (
        <InvitationActionDialog
          {...selection}
          onClose={() => setSelection(null)}
          onComplete={complete}
        />
      )}
      <section className={access.intro} aria-label="Como funcionam os convites">
        <AdminIcon name="users" />
        <div>
          <h2>O acesso começa com um convite</h2>
          <p>
            Escolha o papel da pessoa ao convidá-la. Acompanhe o aceite e a
            validade de cada convite nesta página.
          </p>
        </div>
      </section>
      <section
        className={ui.panel}
        aria-label="Lista de convites"
        aria-busy={loading}
      >
        <div className={styles.panelHeading}>
          <h2>Todos os convites</h2>
          <button
            className={styles.secondaryButton}
            onClick={reload}
            disabled={loading}
          >
            Atualizar
          </button>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{items.length}</strong>{" "}
              {items.length === 1
                ? "convite nesta página"
                : "convites nesta página"}
            </p>
            <span>Página {page + 1}</span>
          </div>
        )}
        {loading ? (
          <p className={styles.formBody} role="status">
            Carregando convites…
          </p>
        ) : error ? (
          <p className={styles.errorNotice} role="alert">
            {error}
          </p>
        ) : items.length === 0 ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="users" />
            </span>
            <h2>
              {page === 0
                ? "Nenhum convite enviado"
                : "Nenhum convite nesta página"}
            </h2>
            <p>Convide uma pessoa para fazer parte da equipe do museu.</p>
            {canReadRoles && (
              <Link
                href="/admin/convites/novo"
                className={styles.primaryButton}
              >
                Convidar usuário
              </Link>
            )}
          </div>
        ) : (
          <ul className={access.cards}>
            {items.map((invitation) => (
              <li key={invitation.id} className={access.card}>
                <div className={styles.invitationDetails}>
                  <h3 className={styles.invitationEmail}>{invitation.email}</h3>
                  <p>
                    {roles.find((role) => role.id === invitation.role_id)
                      ?.name || "Papel indisponível para consulta"}
                  </p>
                  {(invitation.additional_features.length > 0 ||
                    invitation.excluded_features.length > 0) && (
                    <details className={styles.invitationPermissionDetails}>
                      <summary>
                        Permissões individuais (
                        {invitation.additional_features.length} adicionadas,{" "}
                        {invitation.excluded_features.length} removidas)
                      </summary>
                      <InvitationPermissionChanges
                        additionalFeatures={invitation.additional_features}
                        excludedFeatures={invitation.excluded_features}
                      />
                    </details>
                  )}
                  <p>
                    <strong
                      className={access.badge}
                      data-status={invitationStatus(invitation, now)}
                    >
                      {invitationStatus(invitation, now)}
                    </strong>{" "}
                    · Enviado em {formatCollectionDate(invitation.last_sent_at)}
                  </p>
                  {!invitation.accepted_at && !invitation.revoked_at && (
                    <p>
                      Validade:{" "}
                      {new Date(invitation.expires_at).toLocaleString("pt-BR", {
                        timeZone: "America/Fortaleza",
                      })}
                    </p>
                  )}
                </div>
                {!invitation.accepted_at && !invitation.revoked_at && (
                  <div className={styles.invitationActions}>
                    <button
                      className={styles.secondaryButton}
                      aria-label={`Reenviar convite para ${invitation.email}`}
                      disabled={
                        now < Date.parse(invitation.last_sent_at) + 60000
                      }
                      title="Disponível após um minuto do último envio"
                      onClick={() =>
                        setSelection({ invitation, action: "resend" })
                      }
                    >
                      Reenviar
                    </button>
                    <button
                      className={styles.secondaryButton}
                      aria-label={`Revogar convite para ${invitation.email}`}
                      onClick={() =>
                        setSelection({ invitation, action: "revoke" })
                      }
                    >
                      Revogar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <nav className={access.pagination} aria-label="Paginação de convites">
          <button
            className={styles.secondaryButton}
            disabled={loading || page === 0}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </button>
          <span aria-live="polite">Página {page + 1}</span>
          <button
            className={styles.secondaryButton}
            disabled={loading || !hasNext || !!error}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </button>
        </nav>
      </section>
    </AdminLayout>
  );
}
