import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import LocationForm, { editorSections } from "components/admin/location-form";
import LocationGuidance from "components/admin/location-guidance";
import type { AdminPageProps, LocationRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import location from "models/core/location";
import styles from "styles/admin.module.css";

type EditLocationProps = AdminPageProps & {
  location: LocationRecord | null;
};

export const getServerSideProps: GetServerSideProps<EditLocationProps> = async (
  context,
) => {
  const access = await requireAdmin("update:locations")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, location: null } };

  const id = String(context.params?.location_id);
  const validId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const item = validId ? await location.findOneById(id) : undefined;
  if (!item) {
    context.res.statusCode = 404;
    return { props: { ...props, location: null } };
  }
  return {
    props: {
      ...props,
      location: {
        id: item.id,
        code: item.code,
        location_type: item.location_type,
        address: item.address,
        access_notes: item.access_notes,
        parent_id: item.parent_id,
        name: item.name,
        description: item.description,
        is_active: item.is_active,
        created_at: item.created_at.toISOString(),
        updated_at: item.updated_at.toISOString(),
      },
    },
  };
};

export default function EditLocationPage(props: EditLocationProps) {
  return (
    <AdminLayout {...props} title="Editar localização" section="locations">
      <Link href="/admin/localizacoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para localizações
      </Link>
      {props.location ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
              <h1>Editar localização</h1>
              <p>
                Atualize as informações que identificam este local no acervo.
              </p>
            </div>
            <AuditHistoryLink
              entity="locations"
              id={props.location.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise a localização"
            description="Confira a posição na hierarquia e mantenha as orientações de acesso atualizadas."
            sections={editorSections}
            guidance={<LocationGuidance />}
            record={{
              name: props.location.name,
              detail: props.location.code,
              created_at: props.location.created_at,
              updated_at: props.location.updated_at,
            }}
          >
            <LocationForm
              enhanced
              key={props.location.id}
              location={props.location}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="locations" />
          </span>
          <h1>Localização não encontrada</h1>
          <p>
            Esta localização não existe ou foi removida. Consulte a listagem
            para encontrar outra localização.
          </p>
          <Link href="/admin/localizacoes" className={styles.primaryButton}>
            Consultar localizações
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
