import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AcquisitionForm from "components/admin/acquisition-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/acquisition-create.module.css";

export const getServerSideProps = requireAdmin("create:acquisitions");

export default function NewAcquisitionPage(props: AdminPageProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Nova aquisição" section="acquisitions">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/aquisicoes")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para aquisições
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1>Nova aquisição</h1>
          <p>
            Prepare o rascunho com os dados da aquisição e os itens envolvidos.
          </p>
        </div>
      </div>
      <div className={ui.intro}>
        <span className={ui.introIcon}>
          <AdminIcon name="documents" />
        </span>
        <div>
          <strong>Comece pela forma de aquisição</strong>
          <p>
            Esse é o único campo obrigatório para iniciar o rascunho. O número
            será gerado automaticamente. Se informar um valor, preencha também a
            moeda.
          </p>
        </div>
      </div>
      <div className={ui.layout}>
        <AcquisitionForm features={props.viewer.features} guided />
        <aside className={ui.guide} aria-label="Orientações de cadastro">
          <nav aria-label="Seções do cadastro">
            <p className={styles.eyebrow}>NESTE CADASTRO</p>
            <a href="#acquisition-origin">
              <span>01</span>
              <div>
                <strong>Origem e data</strong>
                <small>Forma, cedente e período</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#acquisition-items">
              <span>02</span>
              <div>
                <strong>Itens da aquisição</strong>
                <small>Itens e vínculos de entrada</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#acquisition-documentation">
              <span>03</span>
              <div>
                <strong>Documentação e valores</strong>
                <small>Comprovante, valor e moeda</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
            <a href="#acquisition-observations">
              <span>04</span>
              <div>
                <strong>Condições e observações</strong>
                <small>Acordos e informações internas</small>
              </div>
              <AdminIcon name="chevron" />
            </a>
          </nav>
          <div className={ui.nextSteps}>
            <AdminIcon name="check" />
            <h2>Depois de salvar</h2>
            <ol>
              <li>
                <strong>Confira os itens</strong>
                <p>
                  Revise os vínculos salvos. Você pode adicionar outros itens
                  enquanto a aquisição estiver em rascunho.
                </p>
              </li>
              <li>
                <strong>Revise e aprove</strong>
                <p>
                  Confira os dados antes da aprovação, que incorpora os itens
                  vinculados ao acervo.
                </p>
              </li>
            </ol>
            <p className={ui.draftNote}>
              Salvar o rascunho ainda não incorpora os itens.
            </p>
          </div>
          <div className={ui.guideNote}>
            <AdminIcon name="info" />
            <div>
              <h2>Entrada e aquisição</h2>
              <p>
                A entrada registra a chegada do material. A aquisição documenta
                como o museu obtém a propriedade dos itens.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
