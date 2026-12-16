import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import MediaForm, { editorSections } from "components/admin/media-form";
import MediaGuidance from "components/admin/media-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, MediaRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import media from "models/core/media";
import styles from "styles/admin.module.css";

type EditMediaProps = AdminPageProps & { media: MediaRecord | null };
export const getServerSideProps: GetServerSideProps<EditMediaProps> = async (
  context,
) => {
  const access = await requireAdmin("update:media")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, media: null } };
  const id = String(context.params?.media_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, media: null } };
  }
  try {
    const item = await media.findOneById(id);
    return {
      props: {
        ...props,
        media: {
          ...item,
          captured_at: item.captured_at?.toISOString() ?? null,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
          deleted_at: item.deleted_at?.toISOString() ?? null,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, media: null } };
  }
};

export default function EditMediaPage(props: EditMediaProps) {
  return (
    <AdminLayout {...props} title="Editar mídia" section="media">
      <Link href="/admin/midias" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para mídias
      </Link>
      {props.media ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>MEMÓRIA EM IMAGENS E SONS</p>
              <h1>Editar mídia</h1>
              <p>
                Atualize a autoria, os direitos de uso e a permissão de
                publicação.
              </p>
            </div>
            <AuditHistoryLink
              entity="media"
              id={props.media.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise as informações da mídia"
            description="Atualize os créditos e confira os direitos antes de permitir a publicação."
            sections={editorSections.map((section, index) =>
              index === 0
                ? {
                    ...section,
                    description:
                      "Atualize o nome de identificação do arquivo preservado.",
                  }
                : section,
            )}
            guidance={<MediaGuidance />}
            record={{
              name: props.media.original_filename,
              detail: props.media.publication_allowed
                ? "Publicação permitida"
                : "Mídia privada",
              created_at: props.media.created_at,
              updated_at: props.media.updated_at,
            }}
          >
            <MediaForm
              enhanced
              key={props.media.id}
              media={props.media}
              canReadAgents={props.viewer.features.includes("read:agents")}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="media" />
          </span>
          <h1>Mídia não encontrada</h1>
          <p>
            Esta mídia não existe ou foi removida. Consulte a biblioteca para
            encontrar outro arquivo.
          </p>
          <Link href="/admin/midias" className={styles.primaryButton}>
            Consultar mídias
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
