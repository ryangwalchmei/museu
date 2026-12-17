import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import DocumentForm, { editorSections } from "components/admin/document-form";
import DocumentGuidance from "components/admin/document-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, DocumentRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import document from "models/core/document";
import styles from "styles/admin.module.css";

type EditDocumentProps = AdminPageProps & { document: DocumentRecord | null };
export const getServerSideProps: GetServerSideProps<EditDocumentProps> = async (
  context,
) => {
  const access = await requireAdmin("update:documents")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, document: null } };
  const id = String(context.params?.document_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, document: null } };
  }
  try {
    const item = await document.findOneById(id);
    return {
      props: {
        ...props,
        document: {
          ...item,
          document_date: item.document_date?.toISOString() ?? null,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
          deleted_at: item.deleted_at?.toISOString() ?? null,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, document: null } };
  }
};

export default function EditDocumentPage(props: EditDocumentProps) {
  return (
    <AdminLayout {...props} title="Editar documento" section="documents">
      <Link href="/admin/documentos" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para documentos
      </Link>
      {props.document ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>MEMÓRIA DOCUMENTAL</p>
              <h1>Editar documento</h1>
              <p>
                Atualize a identificação, a autoria e as condições de acesso.
              </p>
            </div>
            <AuditHistoryLink
              entity="documents"
              id={props.document.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise o registro documental"
            description="Confira a classificação e o acesso antes de salvar as alterações."
            sections={editorSections}
            guidance={<DocumentGuidance />}
            record={{
              name: props.document.title,
              detail: props.document.document_type,
              created_at: props.document.created_at,
              updated_at: props.document.updated_at,
            }}
          >
            <DocumentForm
              enhanced
              key={props.document.id}
              item={props.document}
              canReadAgents={props.viewer.features.includes("read:agents")}
              canReadLocations={props.viewer.features.includes(
                "read:locations",
              )}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="documents" />
          </span>
          <h1>Documento não encontrado</h1>
          <p>
            Este documento não existe ou foi removido. Consulte a biblioteca
            para encontrar outro arquivo.
          </p>
          <Link href="/admin/documentos" className={styles.primaryButton}>
            Consultar documentos
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
