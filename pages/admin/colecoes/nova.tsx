import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionForm from "components/admin/collection-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/collection-create.module.css";

export const getServerSideProps = requireAdmin("create:collections");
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
          <p>
            Dê um nome ao conjunto, descreva sua história e defina como ele será
            usado no acervo.
          </p>
        </div>
      </div>
      <div className={ui.layout}>
        <CollectionForm guided />
        <aside className={ui.guide} aria-label="Orientações de cadastro">
          <nav aria-label="Seções do cadastro">
            <p className={styles.eyebrow}>NESTE CADASTRO</p>
            <a href="#collection-identification">
              <span>01</span>
              <div>
                <strong>Identificação</strong>
                <small>Nome e contexto do conjunto</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#collection-situation">
              <span>02</span>
              <div>
                <strong>Situação</strong>
                <small>Disponibilidade para a equipe</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
          </nav>
          <div className={ui.example}>
            <span className={ui.exampleIcon}>
              <AdminIcon name="collections" />
            </span>
            <h2>O que une esta coleção?</h2>
            <p>
              Pense em um tema, uma origem ou uma história compartilhada pelos
              itens.
            </p>
            <div className={ui.exampleContent}>
              <span>EXEMPLO DE PREENCHIMENTO</span>
              <strong>Ferramentas e ofícios</strong>
              <p>
                Instrumentos usados nos ofícios da região, reunidos para
                documentar técnicas e modos de trabalho.
              </p>
            </div>
          </div>
          <div className={ui.guideNote}>
            <AdminIcon name="info" />
            <div>
              <h2>Situação e publicação</h2>
              <p>
                A situação ativa orienta o uso interno da coleção. A publicação
                dos itens no catálogo é definida em cada registro.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
