import access from "styles/admin-access.module.css";
import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AdminDialog from "components/admin/admin-dialog";
import AdminIcon from "components/admin/icons";
import FeatureChecklist from "components/admin/feature-checklist";
import useRoles from "hooks/use-roles";
import requireAdmin from "lib/require-admin";
import { canEditRole, type RoleRecord } from "lib/admin/roles";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:roles");

export default function RolesPage(props: AdminPageProps) {
  const { roles, loading, error, reload } = useRoles(props.allowed);
  const { query: routeQuery } = useRouter();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<RoleRecord | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const filtered = roles.filter((role) =>
    `${role.name} ${role.description ?? ""}`
      .toLocaleLowerCase("pt-BR")
      .includes(query.trim().toLocaleLowerCase("pt-BR")),
  );

  return (
    <AdminLayout {...props} title="Papéis e permissões" section="roles">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO</p>
          <h1>Papéis e permissões</h1>
          <p>Defina o que cada pessoa pode consultar e fazer no museu.</p>
        </div>
        {props.viewer.features.includes("create:roles") && (
          <Link href="/admin/papeis/novo" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Novo papel
          </Link>
        )}
      </div>
      {typeof routeQuery.salvo === "string" && (
        <p role="status" className={styles.successNotice}>
          Papel salvo com sucesso.
        </p>
      )}
      <section className={access.intro} aria-label="Como funcionam os papéis">
        <AdminIcon name="users" />
        <div className={styles.roleIntro}>
          <h2>Acesso de acordo com a responsabilidade</h2>
          <p>
            Um papel reúne permissões. Por exemplo, um catalogador pode
            consultar e editar itens do acervo sem administrar usuários. Em
            Usuários, atribua o papel e retire permissões específicas quando
            necessário.
          </p>
          <p>
            O papel padrão é atribuído na ativação da conta. Administradores
            cuidam dos módulos; permissões técnicas são reservadas a
            desenvolvedores. Visitantes anônimos têm acessos definidos pelo
            sistema e não recebem um papel.
          </p>
          <p>
            Quem tem apenas permissão de consulta pode ver os papéis, sem criar,
            editar ou atribuir acessos.
          </p>
        </div>
      </section>
      <section
        className={`${ui.panel} ${styles.rolesPanel}`}
        aria-label="Papéis cadastrados"
      >
        <div className={styles.panelHeading}>
          <div>
            <h2>Papéis cadastrados</h2>
            <p>Consulte as permissões antes de atribuir um papel.</p>
          </div>
          <button
            className={styles.iconButton}
            type="button"
            onClick={reload}
            disabled={loading}
            aria-label="Atualizar papéis"
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar papéis"
              placeholder="Buscar por nome ou descrição…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> papéis{" "}
              {query.trim() ? "com os filtros selecionados" : "no cadastro"}
            </p>
            {query.trim() && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <p className={styles.loading} role="status">
            Carregando papéis…
          </p>
        ) : error ? (
          <div className={styles.empty}>
            <p role="alert">{error}</p>
            <button
              type="button"
              onClick={reload}
              className={styles.secondaryButton}
            >
              Tentar novamente
            </button>
          </div>
        ) : !filtered.length ? (
          <p className={styles.empty}>
            Nenhum papel encontrado. Ajuste sua busca.
          </p>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={ui.table}>
              <caption className={styles.srOnly}>Papéis e permissões</caption>
              <thead>
                <tr>
                  <th scope="col">Papel</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Permissões</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((role) => (
                  <tr key={role.id}>
                    <td>
                      <strong>{role.name}</strong>
                      <p className={styles.roleDescription}>
                        {role.description || "Sem descrição."}
                      </p>
                    </td>
                    <td data-label="Tipo">
                      {role.is_system ? "Do sistema" : "Personalizado"}
                    </td>
                    <td data-label="Permissões">{role.features.length}</td>
                    <td data-label="Ações">
                      <div className={styles.roleActions}>
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          onClick={() => setSelected(role)}
                          aria-label={`Consultar ${role.name}`}
                        >
                          Consultar
                        </button>
                        {canEditRole(props.viewer.features, role) && (
                          <Link
                            href={`/admin/papeis/editar?id=${encodeURIComponent(role.id)}`}
                            className={styles.secondaryButton}
                            aria-label={`Editar ${role.name}`}
                          >
                            Editar
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {selected && (
        <AdminDialog
          titleId="role-details-title"
          initialFocus={closeRef}
          busy={false}
          onClose={() => setSelected(null)}
          className={styles.roleDialog}
        >
          <div className={styles.featuresDialogBody}>
            <h2 id="role-details-title">{selected.name}</h2>
            <p>{selected.description || "Sem descrição."}</p>
            <FeatureChecklist codes={selected.features} />
          </div>
          <div className={styles.featuresDialogFooter}>
            <button
              type="button"
              ref={closeRef}
              className={styles.secondaryButton}
              onClick={() => setSelected(null)}
            >
              Fechar
            </button>
          </div>
        </AdminDialog>
      )}
    </AdminLayout>
  );
}
