import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AuditHistoryLink from "components/admin/audit-history-link";
import AcquisitionForm from "components/admin/acquisition-form";
import AcquisitionGuidance from "components/admin/acquisition-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import type { AcquisitionView } from "lib/admin/acquisitions";
import requireAdmin from "lib/require-admin";
import acquisition from "models/core/acquisition";
import styles from "styles/admin.module.css";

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
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Editar aquisição</h1>
              <p>
                {props.entry.acquisition_number} · Atualize os dados do
                rascunho.
              </p>
            </div>
            <AuditHistoryLink
              entity="acquisitions"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <div className={styles.formGrid}>
            <AcquisitionForm
              key={props.entry.id}
              item={props.entry}
              features={props.viewer.features}
            />
            <AcquisitionGuidance />
          </div>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="documents" />
          </span>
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
