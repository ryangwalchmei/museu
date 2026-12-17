import EditorLayout from "components/admin/editor-layout";
import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AuditHistoryLink from "components/admin/audit-history-link";
import EntryRecordForm, {
  editorSections,
} from "components/admin/entry-record-form";
import EntryRecordGuidance from "components/admin/entry-record-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import type { EntryRecordView } from "lib/admin/entry-records";
import requireAdmin from "lib/require-admin";
import entryRecord from "models/core/entry-record";
import styles from "styles/admin.module.css";

type EditEntryProps = AdminPageProps & { entry: EntryRecordView | null };

export const getServerSideProps: GetServerSideProps<EditEntryProps> = async (
  context,
) => {
  const access = await requireAdmin("update:entry_records")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, entry: null } };
  const id = String(context.params?.entry_record_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
  try {
    const entry = await entryRecord.findOneById(id);
    return {
      props: {
        ...props,
        entry: {
          ...entry,
          created_at: entry.created_at.toISOString(),
          updated_at: entry.updated_at.toISOString(),
          received_at: entry.received_at?.toISOString() ?? null,
          closed_at: entry.closed_at?.toISOString() ?? null,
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

export default function EditEntryRecordPage(props: EditEntryProps) {
  const editable =
    props.entry &&
    (props.entry.status === "draft" || !props.entry.title) &&
    !props.entry.voided_at;
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Editar entrada" section="entry_records">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/entradas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para entradas
      </Link>
      {props.entry && editable ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Editar entrada</h1>
              <p>
                {props.entry.entry_number} ·{" "}
                {props.entry.status === "draft"
                  ? "Atualize os dados antes de confirmar o recebimento."
                  : "Preencha o título pendente. Os demais dados serão preservados."}
              </p>
            </div>
            <AuditHistoryLink
              entity="entry_records"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise os dados da entrada"
            description="Confira a origem, o comprovante e as condições antes de salvar."
            sections={
              props.entry.status !== "draft" && !props.entry.title
                ? editorSections.slice(0, 1)
                : editorSections
            }
            guidance={<EntryRecordGuidance />}
            record={{
              name: props.entry.title || props.entry.entry_number,
              detail: props.entry.entry_number,
              created_at: props.entry.created_at,
              updated_at: props.entry.updated_at,
            }}
          >
            <EntryRecordForm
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
              ? "Esta entrada não pode ser editada"
              : "Entrada não encontrada"}
          </h1>
          <p>
            {props.entry
              ? "Somente rascunhos podem ser alterados. Consulte a listagem para verificar a situação atual da entrada."
              : "Verifique o endereço ou consulte a listagem para encontrar outra entrada."}
          </p>
          <Link
            href={adminReturnPath(router.query.retorno, "/admin/entradas")}
            className={styles.primaryButton}
          >
            Consultar entradas
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
