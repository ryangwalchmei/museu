import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionItemForm from "components/admin/collection-item-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/item-create.module.css";

export const getServerSideProps = requireAdmin("create:collection_items");
export default function NewCollectionItemPage(props: AdminPageProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Novo item" section="collection_items">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/pecas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para itens
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ACERVO MUSEOLÓGICO</p>
          <h1>Novo item</h1>
          <p>
            Comece a registrar uma nova história do acervo. A catalogação pode
            ser completada depois.
          </p>
        </div>
      </div>
      <div className={ui.intro}>
        <span className={ui.introIcon}>
          <AdminIcon name="collections" />
        </span>
        <div>
          <strong>Um título já é suficiente para começar</strong>
          <p>
            O código de registro é gerado automaticamente. Por padrão, o item
            fica em rascunho, disponível apenas para a equipe com acesso.
          </p>
        </div>
      </div>
      <div className={ui.layout}>
        <CollectionItemForm features={props.viewer.features} guided />
        <aside className={ui.guide} aria-label="Orientações de cadastro">
          <nav aria-label="Seções do cadastro">
            <p className={styles.eyebrow}>NESTE CADASTRO</p>
            <a href="#item-identification">
              <span>01</span>
              <div>
                <strong>Identificação</strong>
                <small>O que é e como se organiza</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#item-history">
              <span>02</span>
              <div>
                <strong>História e produção</strong>
                <small>Origem, período e contexto</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#item-publication-section">
              <span>03</span>
              <div>
                <strong>Catalogação e publicação</strong>
                <small>Registro e acesso ao item</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
          </nav>
          <div className={ui.guideNote}>
            <AdminIcon name="info" />
            <h2>Depois de cadastrar</h2>
            <p>
              Na ficha do item, você poderá adicionar fotos, vincular
              documentos, compartilhar o link e imprimir a etiqueta.
            </p>
          </div>
          <div className={ui.guideNote}>
            <AdminIcon name="lock" />
            <h2>Informações da equipe</h2>
            <p>
              Use as notas internas para observações que não devem aparecer na
              consulta pública.
            </p>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
