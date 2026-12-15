import Link from "next/link";
import ItemShare from "components/item-share";
import PublicItemLayout from "components/public-item-layout";
import PublicItemGallery from "components/public-item-gallery";
import AdminIcon from "components/admin/icons";
import type { PublicItem, PublicItemMedia } from "lib/public-item";
import styles from "styles/public-item.module.css";

export default function PublicItemPage({
  item,
  shareUrl,
  authenticated,
  media,
}: {
  item: PublicItem;
  shareUrl: string;
  authenticated: boolean;
  media: PublicItemMedia[];
}) {
  const production =
    item.production_date_description ||
    [item.production_start_year, item.production_end_year]
      .filter((year) => year !== null)
      .join(" – ");
  const details = [
    ["Nome do objeto", item.object_name],
    ["Período de produção", production],
    ["Local de produção", item.production_place],
  ].filter(([, value]) => value);
  const stories = [
    ["Contexto histórico", item.historical_context],
    ["Procedência", item.provenance_summary],
    ["Inscrições", item.inscriptions],
  ].filter(([, value]) => value);

  return (
    <PublicItemLayout
      title={item.title}
      loginHref={
        !authenticated
          ? `/auth/login?retorno=${encodeURIComponent(`/q/item/${item.id}`)}`
          : undefined
      }
    >
      <nav aria-label="Localização" className={styles.breadcrumb}>
        <Link href="/">Museu Flora</Link>
        <span aria-hidden="true">/</span>
        <span>Acervo</span>
        <span aria-hidden="true">/</span>
        <span>{item.record_code}</span>
      </nav>
      <article className={styles.card}>
        <header className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>CONHEÇA NOSSO ACERVO</p>
            <h1>{item.title}</h1>
            <div className={styles.itemMeta}>
              <span className={styles.recordCode}>{item.record_code}</span>
              {item.object_name && <span>{item.object_name}</span>}
            </div>
          </div>
          <ItemShare url={shareUrl} title={item.title} />
        </header>
        <div className={styles.hero}>
          <PublicItemGallery key={item.id} entries={media} />
          <section className={styles.about} aria-labelledby="description-title">
            <p className={styles.eyebrow}>MEMÓRIA PRESERVADA</p>
            <h2 id="description-title">Sobre o item</h2>
            <p
              className={
                item.description ? styles.description : styles.emptyText
              }
            >
              {item.description ||
                "A descrição deste item ainda não está disponível. Novas informações poderão ser incorporadas à ficha."}
            </p>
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
          </section>
        </div>
        {stories.length > 0 && (
          <section className={styles.stories} aria-labelledby="stories-title">
            <div className={styles.sectionHeading}>
              <AdminIcon name="history" />
              <h2 id="stories-title">Histórias e detalhes</h2>
            </div>
            <div className={styles.storyGrid}>
              {stories.map(([label, value]) => (
                <section key={label} className={styles.story}>
                  <h3>{label}</h3>
                  <p>{value}</p>
                </section>
              ))}
            </div>
          </section>
        )}
        <div className={styles.itemFooter}>
          <AdminIcon name="museum" />
          <p>
            Parte do acervo do Museu Flora.
            <span> Preservar a memória é manter nossas histórias vivas.</span>
          </p>
        </div>
      </article>
    </PublicItemLayout>
  );
}
