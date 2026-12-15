import Head from "next/head";
import Link from "next/link";
import ItemShare from "components/item-share";
import ThemeToggle from "components/theme-toggle";
import { useTheme } from "components/theme-provider";
import type { PublicItem } from "lib/public-item";
import adminStyles from "styles/admin.module.css";
import styles from "styles/public-item.module.css";

export default function PublicItemPage({
  item,
  shareUrl,
  authenticated,
}: {
  item: PublicItem;
  shareUrl: string;
  authenticated: boolean;
}) {
  const { light, toggleTheme } = useTheme();
  const production =
    item.production_date_description ||
    [item.production_start_year, item.production_end_year]
      .filter((year) => year !== null)
      .join(" – ");
  const details = [
    ["Nome do objeto", item.object_name],
    ["Produção", production],
    ["Local de produção", item.production_place],
    ["Procedência", item.provenance_summary],
    ["Inscrições", item.inscriptions],
  ].filter(([, value]) => value);

  return (
    <div
      className={`${adminStyles.shell} ${styles.page}`}
      data-theme={light ? "light" : "dark"}
    >
      <Head>
        <title>{item.title} | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={styles.container}>
        <header className={styles.header}>
          <Link href="/" className={styles.brand}>
            Museu Flora
          </Link>
          <div className={styles.actions}>
            {!authenticated && (
              <Link
                href={`/auth/login?retorno=${encodeURIComponent(`/q/item/${item.id}`)}`}
                className={adminStyles.secondaryButton}
              >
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
        <main className={styles.card}>
          <div className={styles.heading}>
            <div>
              <p className={adminStyles.eyebrow}>ACERVO · {item.record_code}</p>
              <h1>{item.title}</h1>
            </div>
            <ItemShare url={shareUrl} title={item.title} />
          </div>
          {item.description && (
            <section
              className={styles.section}
              aria-labelledby="description-title"
            >
              <h2 id="description-title">Sobre o item</h2>
              <p>{item.description}</p>
            </section>
          )}
          {item.historical_context && (
            <section className={styles.section} aria-labelledby="history-title">
              <h2 id="history-title">Contexto histórico</h2>
              <p>{item.historical_context}</p>
            </section>
          )}
          {details.length > 0 && (
            <dl className={styles.details}>
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </main>
        <footer className={styles.footer}>
          Museu Flora · Memória que floresce
        </footer>
      </div>
    </div>
  );
}
