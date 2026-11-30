import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionForm from "components/admin/collection-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin(true);
export default function NewCollectionPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova coleção" section="collections">
      <Link href="/admin/colecoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para coleções
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Nova coleção</h1>
          <p>Um novo conjunto para preservar e compartilhar a história.</p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <CollectionForm />
        <aside className={styles.formAside}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="collections" />
          </span>
          <h2>Uma coleção com propósito.</h2>
          <p>
            Agrupe peças que compartilham uma história, uma origem ou uma
            relação temática.
          </p>
          <ol>
            <li>
              <strong>Dê um nome significativo</strong>
              <span>Prefira nomes que a equipe reconheça com facilidade.</span>
            </li>
            <li>
              <strong>Contextualize o conjunto</strong>
              <span>
                Descreva o tema e os critérios que aproximam suas peças.
              </span>
            </li>
            <li>
              <strong>Defina a situação</strong>
              <span>
                Coleções inativas continuam registradas para consulta.
              </span>
            </li>
          </ol>
          <div className={styles.asideNote}>
            <AdminIcon name="info" />
            <p>
              A situação ativa organiza o uso interno. Ela não representa
              publicação no catálogo.
            </p>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
