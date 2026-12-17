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

export default function EntryReceiptPage(props: EditEntryProps) {
  const editable =
    props.entry &&
    ["draft", "open"].includes(props.entry.status) &&
    !props.entry.voided_at &&
    !props.entry.receipt_document_id;
  const router = useRouter();
  return (
    <AdminLayout
      {...props}
      title="Adicionar comprovante"
      section="entry_records"
    >
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/entradas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para entradas
      </Link>
      {props.entry && editable && !props.entry.title ? (
        <section className={`${styles.panel} ${styles.empty}`}>
          <h1>Preencha o título da entrada</h1>
          <p>
            O título será usado para identificar o comprovante em Documentos.
          </p>
          <Link
            href={`/admin/entradas/${encodeURIComponent(props.entry.id)}/editar`}
            className={styles.primaryButton}
          >
            Preencher título
          </Link>
        </section>
      ) : props.entry && editable ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Adicionar comprovante</h1>
              <p>
                {props.entry.entry_number} · Atualize os dados antes de
                confirmar o recebimento.
              </p>
            </div>
            <AuditHistoryLink
              entity="entry_records"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Complete a documentação"
            description="Vincule o comprovante que documenta o recebimento deste material."
            sections={editorSections.slice(1, 2)}
            guidance={<EntryRecordGuidance />}
            record={{
              name: props.entry.title || props.entry.entry_number,
              detail: props.entry.entry_number,
            }}
          >
            <EntryRecordForm
              enhanced
              receiptOnly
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
              ? "Não é possível adicionar um comprovante"
              : "Entrada não encontrada"}
          </h1>
          <p>
            {props.entry
              ? "O comprovante pode ser adicionado a entradas em rascunho ou abertas, sem documento vinculado. Consulte a situação atual na listagem."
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
