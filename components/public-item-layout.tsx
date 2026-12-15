import Head from "next/head";
import Link from "next/link";
import type { ReactNode } from "react";
import AdminIcon from "components/admin/icons";
import ThemeToggle from "components/theme-toggle";
import { useTheme } from "components/theme-provider";
import adminStyles from "styles/admin.module.css";
import styles from "styles/public-item.module.css";

export default function PublicItemLayout({
  title,
  loginHref,
  children,
}: {
  title: string;
  loginHref?: string;
  children: ReactNode;
}) {
  const { light, toggleTheme } = useTheme();
  return (
    <div
      className={`${adminStyles.shell} ${styles.page}`}
      data-theme={light ? "light" : "dark"}
    >
      <Head>
        <title>{title} | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <a href="#public-item-content" className={adminStyles.skipLink}>
        Pular para o conteúdo
      </a>
      <div className={styles.container}>
        <header className={styles.header}>
          <Link
            href="/"
            className={styles.brand}
            aria-label="Museu Flora — início"
          >
            <AdminIcon name="museum" />
            <span>
              Museu Flora<small>MEMÓRIA QUE FLORESCE</small>
            </span>
          </Link>
          <div className={styles.actions}>
            {loginHref && (
              <Link href={loginHref} className={adminStyles.secondaryButton}>
                Entrar
              </Link>
            )}
            <ThemeToggle
              light={light}
              onToggle={toggleTheme}
              className={adminStyles.iconButton}
            />
          </div>
        </header>
        <main id="public-item-content" tabIndex={-1}>
          {children}
        </main>
        <footer className={styles.footer}>
          <span>Museu Flora · Acervo e memória</span>
          <Link href="/">
            Conheça o museu <span aria-hidden="true">↗</span>
          </Link>
        </footer>
      </div>
    </div>
  );
}
