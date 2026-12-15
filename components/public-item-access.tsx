import Link from "next/link";
import AdminIcon from "components/admin/icons";
import PublicItemLayout from "components/public-item-layout";
import adminStyles from "styles/admin.module.css";
import styles from "styles/public-item.module.css";

export default function PublicItemAccess({
  statusCode,
  authenticated,
  returnPath,
}: {
  statusCode: 403 | 404;
  authenticated: boolean;
  returnPath: string | null;
}) {
  const restricted = statusCode === 403;
  const loginHref =
    restricted && !authenticated && returnPath
      ? `/auth/login?retorno=${encodeURIComponent(returnPath)}`
      : undefined;
  const title = restricted ? "Consulta restrita" : "Item indisponível";
  return (
    <PublicItemLayout title={title}>
      <section className={styles.accessCard}>
        <div className={styles.accessIcon}>
          <AdminIcon name={restricted ? "lock" : "museum"} />
        </div>
        <p className={styles.eyebrow}>CONSULTA DO ACERVO</p>
        <h1>{title}</h1>
        <p className={styles.accessDescription}>
          {restricted
            ? authenticated
              ? "Sua conta não possui permissão para consultar este item. Se você faz parte da equipe, solicite acesso ao responsável pelo acervo."
              : "Este item exige acesso autorizado. Entre com sua conta para verificar sua permissão e continuar a consulta."
            : "Não foi possível encontrar este item. Ele pode ter sido removido ou o link pode estar incorreto."}
        </p>
        <div className={styles.accessActions}>
          {loginHref && (
            <Link href={loginHref} className={adminStyles.primaryButton}>
              Entrar para consultar <AdminIcon name="arrow" />
            </Link>
          )}
          <Link href="/" className={adminStyles.secondaryButton}>
            Voltar ao museu
          </Link>
        </div>
        {loginHref && (
          <p className={styles.accessHint}>
            Após entrar, você volta automaticamente para esta consulta.
          </p>
        )}
      </section>
    </PublicItemLayout>
  );
}
