import EditorLayout from "components/admin/editor-layout";
import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import EntryRecordForm, {
  editorSections,
} from "components/admin/entry-record-form";
import EntryRecordGuidance from "components/admin/entry-record-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:entry_records");

export default function NewEntryRecordPage(props: AdminPageProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Nova entrada" section="entry_records">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/entradas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para entradas
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1>Nova entrada</h1>
          <p>
            Prepare o registro com o motivo e as condições de entrada do
            material.
          </p>
        </div>
      </div>
      <EditorLayout
        title="Prepare o recebimento"
        description="Identifique o material e registre as condições antes de confirmar a entrada."
        sections={editorSections}
        guidance={<EntryRecordGuidance />}
      >
        <EntryRecordForm enhanced features={props.viewer.features} />
      </EditorLayout>
    </AdminLayout>
  );
}
