import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AuditHistoryLink from "components/admin/audit-history-link";
import AcquisitionForm from "components/admin/acquisition-form";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import {
  acquisitionMethodLabels,
  acquisitionStatusLabels,
  formatEntryDate,
  type AcquisitionView,
} from "lib/admin/acquisitions";
import requireAdmin from "lib/require-admin";
import acquisition from "models/core/acquisition";
import styles from "styles/admin.module.css";
import ui from "styles/acquisition-create.module.css";
import edit from "styles/acquisition-edit.module.css";

type EditAcquisitionProps = AdminPageProps & { entry: AcquisitionView | null };

export const getServerSideProps: GetServerSideProps<
  EditAcquisitionProps
> = async (context) => {
  const access = await requireAdmin("update:acquisitions")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, entry: null } };
  const id = String(context.params?.acquisition_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
  try {
    const entry = await acquisition.findOneById(id);
    return {
      props: {
        ...props,
        entry: {
          ...entry,
          created_at: entry.created_at.toISOString(),
          updated_at: entry.updated_at.toISOString(),
          approved_at: entry.approved_at?.toISOString() ?? null,
          voided_at: entry.voided_at?.toISOString() ?? null,
          cancelled_at: entry.cancelled_at?.toISOString() ?? null,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
};

export default function EditAcquisitionPage(props: EditAcquisitionProps) {
  const editable =
    props.entry && props.entry.status === "draft" && !props.entry.voided_at;
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Editar aquisição" section="acquisitions">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/aquisicoes")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para aquisições
      </Link>
      {props.entry && editable ? (
        <>
          <div className={`${styles.pageHeading} ${edit.heading}`}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Editar aquisição</h1>
              <p>Revise a origem, os documentos e as condições da aquisição.</p>
            </div>
            <AuditHistoryLink
              entity="acquisitions"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <section className={edit.record} aria-label="Aquisição em edição">
            <div className={edit.identity}>
              <span className={edit.recordIcon}>
                <AdminIcon name="documents" />
              </span>
              <div>
                <p className={styles.eyebrow}>AQUISIÇÃO EM EDIÇÃO</p>
                <h2>{props.entry.acquisition_number}</h2>
                <div className={edit.status}>
                  <span className={edit.badge}>Rascunho</span>
                  <span>{acquisitionMethodLabels[props.entry.method]}</span>
                </div>
              </div>
            </div>
            <dl className={edit.metadata}>
              <div>
                <dt>Cadastrada em</dt>
                <dd>
                  <time dateTime={props.entry.created_at}>
                    {formatEntryDate(props.entry.created_at)}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Última atualização</dt>
                <dd>
                  <time dateTime={props.entry.updated_at}>
                    {formatEntryDate(props.entry.updated_at)}
                  </time>
                </dd>
              </div>
            </dl>
          </section>
          <div className={ui.layout}>
            <AcquisitionForm
              key={props.entry.id}
              item={props.entry}
              features={props.viewer.features}
              guided
            />
            <aside className={ui.guide} aria-label="Orientações de edição">
              <nav aria-label="Seções da edição">
                <p className={styles.eyebrow}>NESTA EDIÇÃO</p>
                <a href="#acquisition-origin">
                  <span>01</span>
                  <div>
                    <strong>Origem e data</strong>
                    <small>Forma, cedente e período</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
                <a href="#acquisition-documentation">
                  <span>02</span>
                  <div>
                    <strong>Documentação e valores</strong>
                    <small>Comprovante, valor e moeda</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
                <a href="#acquisition-observations">
                  <span>03</span>
                  <div>
                    <strong>Condições e observações</strong>
                    <small>Acordos e informações internas</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
              </nav>
              <div className={edit.reviewNote}>
                <AdminIcon name="edit" />
                <h2>Revise o rascunho</h2>
                <p>
                  A forma de aquisição é obrigatória. Complete os demais campos
                  conforme as informações conhecidas. Se informar um valor,
                  preencha também a moeda.
                </p>
                <p className={ui.draftNote}>
                  Salvar alterações mantém a aquisição em rascunho. A aprovação
                  é uma etapa separada.
                </p>
              </div>
              <div className={ui.guideNote}>
                <AdminIcon name="collections" />
                <div>
                  <h2>Itens e aprovação</h2>
                  <p>
                    Depois de salvar, os detalhes da aquisição serão abertos.
                    Neles, você pode gerenciar os itens vinculados e revisar a
                    aprovação, conforme suas permissões.
                  </p>
                </div>
              </div>
              <div className={ui.guideNote}>
                <AdminIcon name="history" />
                <div>
                  <h2>Histórico preservado</h2>
                  <p>
                    As alterações ficam registradas no histórico. Confira os
                    dados antes de concluir a revisão.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="documents" />
          </span>
          {props.entry && (
            <p className={edit.blockedRecord}>
              {props.entry.acquisition_number} ·{" "}
              {acquisitionStatusLabels[props.entry.status]}
              {props.entry.voided_at ? " · Invalidada" : ""}
            </p>
          )}
          <h1>
            {props.entry
              ? "Esta aquisição não pode ser editada"
              : "Aquisição não encontrada"}
          </h1>
          <p>
            {props.entry
              ? "Somente rascunhos podem ser alterados. Consulte a listagem para verificar a situação atual da aquisição."
              : "Verifique o endereço ou consulte a listagem para encontrar outra aquisição."}
          </p>
          <Link
            href={adminReturnPath(router.query.retorno, "/admin/aquisicoes")}
            className={styles.primaryButton}
          >
            Consultar aquisições
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
