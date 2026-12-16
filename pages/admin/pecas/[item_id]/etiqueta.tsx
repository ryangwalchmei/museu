import Head from "next/head";
import Link from "next/link";
import ErrorPage from "next/error";
import { useCallback, useState } from "react";
import { useTheme } from "components/theme-provider";
import ThemeToggle from "components/theme-toggle";
import AdminIcon from "components/admin/icons";
import { getItemQrLabel, type ItemQrLabelProps } from "lib/item-qr-label";
import adminStyles from "styles/admin.module.css";
import styles from "styles/item-qr-label.module.css";
import ItemShare from "components/item-share";

export const getServerSideProps = getItemQrLabel;

export default function ItemQrLabelPage({ allowed, label }: ItemQrLabelProps) {
  const { light, toggleTheme } = useTheme();
  const [imageStatus, setImageStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const checkImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete)
      setImageStatus(image.naturalWidth > 0 ? "ready" : "error");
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
    <div
      className={`${adminStyles.shell} ${styles.page}`}
      data-theme={light ? "light" : "dark"}
    >
      <Head>
        <title>Etiqueta · {label.record_code} | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <a
        href="#label-content"
        className={`${adminStyles.skipLink} ${styles.skipLink}`}
      >
        Ir para o conteúdo
      </a>
      <header className={styles.topbar}>
        <Link href="/admin" className={styles.brand}>
          <AdminIcon name="museum" />
          <span>
            Museu Flora<small>Identificação do acervo</small>
          </span>
        </Link>
        <ThemeToggle
          light={light}
          onToggle={toggleTheme}
          className={adminStyles.iconButton}
        />
      </header>
      <main id="label-content" className={styles.container} tabIndex={-1}>
        <header className={styles.heading}>
          <Link
            href={`/admin/pecas/${label.id}`}
            className={adminStyles.backLink}
          >
            <AdminIcon name="back" />
            Voltar ao item
          </Link>
          <p className={styles.eyebrow}>DO ACERVO À CONSULTA</p>
          <h1>Imprimir etiqueta</h1>
          <p>Uma identificação para a peça, um caminho para sua história.</p>
        </header>
        <div className={styles.workspace}>
          <section
            className={styles.preview}
            aria-labelledby="label-preview-title"
          >
            <div className={styles.previewHeading}>
              <div>
                <AdminIcon name="print" />
                <h2 id="label-preview-title">Prévia da etiqueta</h2>
              </div>
              <span className={styles.dimension}>80 mm de largura</span>
            </div>
            <div className={styles.stage}>
              {imageStatus === "error" ? (
                <div className={styles.imageError} role="alert">
                  <AdminIcon name="info" />
                  <h3>Não foi possível carregar o QR Code</h3>
                  <p>Recarregue a página para preparar a etiqueta novamente.</p>
                  <button
                    type="button"
                    className={adminStyles.secondaryButton}
                    onClick={() => window.location.reload()}
                  >
                    <AdminIcon name="refresh" />
                    Recarregar página
                  </button>
                </div>
              ) : (
                <section
                  className={styles.label}
                  aria-label={`Etiqueta de ${label.title}`}
                >
                  {/* The server generates this data URI at print resolution. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={checkImage}
                    src={label.image}
                    alt={`QR Code para consultar ${label.title}`}
                    width={600}
                    height={600}
                    onLoad={() => setImageStatus("ready")}
                    onError={() => setImageStatus("error")}
                  />
                  <div className={styles.caption}>
                    <p className={styles.museum}>Museu Flora</p>
                    <h2>{label.title}</h2>
                    <p className={styles.code}>{label.record_code}</p>
                    <p className={styles.scan}>Escaneie para consultar</p>
                  </div>
                </section>
              )}
            </div>
            <div className={styles.previewNote}>
              <AdminIcon name="info" />
              <p>
                Apenas a etiqueta será impressa. A largura é de 80 mm e a altura
                acompanha o título do item.
              </p>
            </div>
            <div className={styles.printTips}>
              <h3>Para uma boa impressão</h3>
              <ol>
                <li>
                  <span>01</span>
                  <div>
                    <strong>Tamanho real</strong>
                    <p>Escolha escala de 100% nas opções de impressão.</p>
                  </div>
                </li>
                <li>
                  <span>02</span>
                  <div>
                    <strong>Somente a etiqueta</strong>
                    <p>Desative os cabeçalhos e rodapés do navegador.</p>
                  </div>
                </li>
                <li>
                  <span>03</span>
                  <div>
                    <strong>Teste a leitura</strong>
                    <p>Escaneie com o celular antes de fixar a etiqueta.</p>
                  </div>
                </li>
              </ol>
            </div>
          </section>
          <aside className={styles.controls} aria-label="Preparar impressão">
            <section
              className={styles.printCard}
              aria-labelledby="label-item-title"
            >
              <p className={styles.cardEyebrow}>ETIQUETA DESTE ITEM</p>
              <h2 id="label-item-title">{label.title}</h2>
              <span className={styles.recordCode}>{label.record_code}</span>
              <div className={styles.ready} role="status">
                <AdminIcon name={imageStatus === "ready" ? "check" : "info"} />
                <span>
                  {imageStatus === "ready"
                    ? "Etiqueta pronta para imprimir"
                    : imageStatus === "error"
                      ? "QR Code indisponível"
                      : "Preparando o QR Code…"}
                </span>
              </div>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={adminStyles.primaryButton}
                  disabled={imageStatus !== "ready"}
                  onClick={() => window.print()}
                >
                  <AdminIcon name="print" />
                  Imprimir etiqueta
                </button>
                {imageStatus === "ready" && (
                  <a
                    className={adminStyles.secondaryButton}
                    href={label.image}
                    download={`qr-item-${label.id}.png`}
                  >
                    <AdminIcon name="download" />
                    Baixar QR Code (PNG)
                  </a>
                )}
              </div>
              <p className={styles.downloadHint}>
                O PNG contém apenas o QR Code. Para salvar a etiqueta completa,
                escolha “Salvar como PDF” na janela de impressão.
              </p>
            </section>
            <section
              className={styles.shareCard}
              aria-labelledby="label-share-title"
            >
              <span className={styles.shareIcon}>
                <AdminIcon name="share" />
              </span>
              <h2 id="label-share-title">A mesma consulta, por link</h2>
              <p>Envie a ficha do item sem precisar imprimir a etiqueta.</p>
              <ItemShare url={label.url} title={label.title} />
              <details className={styles.destination}>
                <summary>Destino e acesso ao item</summary>
                <p>
                  O QR Code e o link levam à mesma ficha. Itens públicos podem
                  ser consultados por visitantes; itens privados exigem login e
                  permissão de acesso.
                </p>
                <a href={label.url}>
                  Abrir consulta do item
                  <AdminIcon name="external" />
                </a>
                <p className={styles.url}>{label.url}</p>
              </details>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
