import Head from "next/head";
import Link from "next/link";
import ErrorPage from "next/error";
import { useCallback, useState } from "react";
import { useTheme } from "components/theme-provider";
import { getItemQrLabel, type ItemQrLabelProps } from "lib/item-qr-label";
import adminStyles from "styles/admin.module.css";
import styles from "styles/item-qr-label.module.css";
import ItemShare from "components/item-share";

export const getServerSideProps = getItemQrLabel;

export default function ItemQrLabelPage({ allowed, label }: ItemQrLabelProps) {
  const { light } = useTheme();
  const [imageReady, setImageReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const checkImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth > 0) setImageReady(true);
  }, []);

  if (!allowed || !label) {
    return (
      <ErrorPage
        statusCode={403}
        title="Você não possui permissão para consultar este item."
      />
    );
  }

  return (
    <main
      className={`${adminStyles.shell} ${styles.page}`}
      data-theme={light ? "light" : "dark"}
    >
      <Head>
        <title>Etiqueta · {label.record_code} | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className={styles.container}>
        <header className={styles.heading}>
          <Link
            href={`/admin/pecas/${label.id}`}
            className={adminStyles.backLink}
          >
            Voltar ao item
          </Link>
          <p className={styles.eyebrow}>IDENTIFICAÇÃO DO ACERVO</p>
          <h1>Prepare a etiqueta do item</h1>
          <p>Prepare a etiqueta para facilitar a consulta pelo celular.</p>
        </header>
        <div className={styles.workspace}>
          <section
            className={styles.preview}
            aria-labelledby="label-preview-title"
          >
            <div className={styles.previewHeading}>
              <h2 id="label-preview-title">Prévia da etiqueta</h2>
              <span>80 mm de largura</span>
            </div>
            <div className={styles.stage}>
              <section
                className={styles.label}
                aria-label={`Etiqueta de ${label.title}`}
              >
                {/* A data URI is already generated at print resolution on the server. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={checkImage}
                  src={label.image}
                  alt={`QR Code para consultar ${label.title}`}
                  width={600}
                  height={600}
                  onLoad={() => setImageReady(true)}
                  onError={() => setImageFailed(true)}
                />
                <div className={styles.caption}>
                  <p className={styles.museum}>Museu Flora</p>
                  <h2>{label.title}</h2>
                  <p className={styles.code}>{label.record_code}</p>
                  <p className={styles.scan}>Escaneie para consultar</p>
                </div>
              </section>
            </div>
            <p className={styles.previewNote}>
              Apenas a etiqueta será impressa. A altura acompanha o título do
              item.
            </p>
          </section>
          <aside className={styles.controls} aria-label="Preparar impressão">
            <span className={styles.recordCode}>{label.record_code}</span>
            <h2>{label.title}</h2>
            <p className={styles.hint}>
              Escolha como deseja usar a identificação deste item.
            </p>
            <div className={styles.actions}>
              <ItemShare url={label.url} title={label.title} />
              <button
                type="button"
                className={adminStyles.primaryButton}
                disabled={!imageReady || imageFailed}
                onClick={() => window.print()}
              >
                {imageFailed
                  ? "Impressão indisponível"
                  : imageReady
                    ? "Imprimir etiqueta"
                    : "Preparando etiqueta…"}
              </button>
              <a
                className={adminStyles.secondaryButton}
                href={label.image}
                download={`qr-item-${label.id}.png`}
              >
                Baixar QR Code (PNG)
              </a>
            </div>
            <div className={styles.printTips}>
              <h3>Antes de imprimir</h3>
              <ul>
                <li>Use escala de 100% ou tamanho real.</li>
                <li>Desative cabeçalhos e rodapés.</li>
                <li>
                  Confira a leitura com o celular antes de fixar a etiqueta.
                </li>
              </ul>
            </div>
            <details className={styles.destination}>
              <summary>Para onde o QR Code leva?</summary>
              <p>
                À ficha deste item. Itens públicos podem ser consultados por
                visitantes. Itens privados exigem login e permissão de acesso ao
                acervo.
              </p>
              <a href={label.url}>Abrir consulta do item ↗</a>
              <p className={styles.url}>{label.url}</p>
            </details>
            {imageFailed && (
              <p className={styles.error} role="alert">
                Não foi possível carregar o QR Code. Recarregue a página antes
                de imprimir.
              </p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
