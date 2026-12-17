import EditorLayout from "components/admin/editor-layout";
import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AuditHistoryLink from "components/admin/audit-history-link";
import LoanForm, { editorSections } from "components/admin/loan-form";
import LoanGuidance from "components/admin/loan-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import type { LoanView } from "lib/admin/loans";
import requireAdmin from "lib/require-admin";
import loan from "models/core/loan";
import styles from "styles/admin.module.css";

type EditLoanProps = AdminPageProps & { entry: LoanView | null };

export const getServerSideProps: GetServerSideProps<EditLoanProps> = async (
  context,
) => {
  const access = await requireAdmin("update:loans")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, entry: null } };
  const id = String(context.params?.loan_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
  try {
    const entry = await loan.findOneById(id);
    return {
      props: {
        ...props,
        entry: {
          ...entry,
          created_at: entry.created_at.toISOString(),
          updated_at: entry.updated_at.toISOString(),
          voided_at: entry.voided_at?.toISOString() ?? null,
          approved_at: entry.approved_at?.toISOString() ?? null,
          closed_at: entry.closed_at?.toISOString() ?? null,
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

export default function EditLoanPage(props: EditLoanProps) {
  const editable =
    props.entry && props.entry.status === "draft" && !props.entry.voided_at;
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Editar empréstimo" section="loans">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/emprestimos")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para empréstimos
      </Link>
      {props.entry && editable ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Editar empréstimo</h1>
              <p>
                {props.entry.loan_number} · Atualize os dados do planejamento.
              </p>
            </div>
            <AuditHistoryLink
              entity="loans"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise o acordo"
            description="Confirme os participantes, o período e os documentos antes de salvar. As ações sobre os itens e a situação do empréstimo ficam nos detalhes do registro."
            sections={editorSections}
            guidance={<LoanGuidance />}
            record={{
              name: props.entry.loan_number,
              detail: props.entry.purpose,
              created_at: props.entry.created_at,
              updated_at: props.entry.updated_at,
            }}
          >
            <LoanForm
              enhanced
              key={props.entry.id}
              item={props.entry}
              features={props.viewer.features}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="documents" />
          </span>
          <h1>
            {props.entry
              ? "Este empréstimo não pode ser editado"
              : "Empréstimo não encontrado"}
          </h1>
          <p>
            {props.entry
              ? "Somente rascunhos não invalidados podem ser alterados. Consulte a listagem para verificar a situação atual do empréstimo."
              : "Verifique o endereço ou consulte a listagem para encontrar outro empréstimo."}
          </p>
          <Link
            href={adminReturnPath(router.query.retorno, "/admin/emprestimos")}
            className={styles.primaryButton}
          >
            Consultar empréstimos
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
