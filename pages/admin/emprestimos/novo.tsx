import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import LoanForm from "components/admin/loan-form";
import LoanGuidance from "components/admin/loan-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:loans");

export default function NewLoanPage(props: AdminPageProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Novo empréstimo" section="loans">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/emprestimos")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para empréstimos
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1>Novo empréstimo</h1>
          <p>
            Informe a direção, a outra parte envolvida e a finalidade. Complete
            os demais dados conforme o planejamento avançar.
          </p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <LoanForm features={props.viewer.features} />
        <LoanGuidance />
      </div>
    </AdminLayout>
  );
}
