import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/router";
import type QrScanner from "qr-scanner";
import AdminIcon from "components/admin/icons";
import { cameraErrorMessage, itemQrDestination } from "lib/item-qr-reader";
import adminStyles from "styles/admin.module.css";
import styles from "styles/item-qr-reader.module.css";

export default function ItemQrReader() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const attemptRef = useRef(0);
  const startingRef = useRef(false);
  const [status, setStatus] = useState<
    "idle" | "starting" | "scanning" | "opening"
  >("idle");
  const [cameraKey, setCameraKey] = useState(0);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");

  const stopCamera = useCallback(() => {
    attemptRef.current += 1;
    startingRef.current = false;
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      void scanner.pause(true);
      scanner.destroy();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    // QrScanner.destroy() schedules a delayed pause. Give the next attempt a
    // fresh video so the old scanner cannot stop the new stream.
    setCameraKey((key) => key + 1);
  }, []);

  useEffect(() => {
    function pause() {
      stopCamera();
      setStatus("idle");
    }
    function visibilityChanged() {
      if (document.hidden) pause();
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", pause);
    router.events.on("routeChangeStart", pause);
    return () => {
      stopCamera();
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", pause);
      router.events.off("routeChangeStart", pause);
    };
  }, [router.events, stopCamera]);

  async function openDestination(path: string) {
    stopCamera();
    setStatus("opening");
    try {
      const navigated = await router.push(path);
      if (!navigated) throw new Error("Navigation cancelled");
    } catch {
      setStatus("idle");
      setError(
        "Não foi possível abrir a consulta. Verifique sua conexão e tente novamente.",
      );
    }
  }

  async function startCamera() {
    if (startingRef.current || scannerRef.current || status === "opening")
      return;
    setError("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "A câmera precisa de uma conexão HTTPS e de um navegador compatível. Você também pode buscar pelo código de registro abaixo.",
      );
      return;
    }
    const attempt = ++attemptRef.current;
    startingRef.current = true;
    setStatus("starting");

    try {
      const { default: Scanner } = await import("qr-scanner");
      if (attempt !== attemptRef.current || !videoRef.current) return;
      // Request access directly so permission errors are not hidden by the decoder.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (attempt !== attemptRef.current || !videoRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      const scanner = new Scanner(
        videoRef.current,
        (result) => {
          if (attempt !== attemptRef.current) return;
          const path = itemQrDestination(result.data, window.location.origin);
          if (!path) {
            stopCamera();
            setStatus("idle");
            setError(
              "Este QR Code não é uma etiqueta de item deste site. Confira a etiqueta e tente novamente.",
            );
            return;
          }
          void openDestination(path);
        },
        {
          preferredCamera: "environment",
          maxScansPerSecond: 8,
          returnDetailedScanResult: true,
          highlightScanRegion: true,
          overlay: overlayRef.current ?? undefined,
        },
      );
      scannerRef.current = scanner;
      await scanner.start();
      if (attempt !== attemptRef.current) {
        scanner.destroy();
        return;
      }
      startingRef.current = false;
      setStatus("scanning");
    } catch (failure) {
      if (attempt !== attemptRef.current) return;
      stopCamera();
      setStatus("idle");
      setError(cameraErrorMessage(failure));
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim() || status === "opening") return;
    setError("");
    void openDestination(
      `/admin/pecas?busca=${encodeURIComponent(code.trim())}`,
    );
  }

  const active = status === "starting" || status === "scanning";
  const statusText = {
    idle: "Câmera desligada",
    starting: "Aguardando acesso à câmera…",
    scanning: "Câmera ativa • leitura automática",
    opening: "Abrindo consulta…",
  }[status];

  return (
    <div className={styles.layout}>
      <section
        className={`${adminStyles.panel} ${styles.reader}`}
        aria-labelledby="camera-title"
      >
        <div className={styles.heading}>
          <div>
            <span className={styles.eyebrow}>PELA ETIQUETA</span>
            <h2 id="camera-title">Escanear QR Code</h2>
          </div>
          <span className={styles.badge}>01 / Câmera</span>
        </div>
        <div className={styles.viewport} data-status={status}>
          <video
            key={cameraKey}
            ref={videoRef}
            muted
            playsInline
            className={styles.video}
            aria-label="Imagem da câmera para leitura do QR Code"
          />
          <div
            ref={overlayRef}
            className={`${styles.frame} ${styles.scanFrame}`}
            aria-hidden="true"
          >
            <span />
            <span />
            <span />
            <span />
          </div>
          {status !== "scanning" && (
            <div className={styles.placeholder}>
              <span className={styles.frame} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <svg
                  viewBox="0 0 40 40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M4 4h12v12H4zM24 4h12v12H24zM4 24h12v12H4zM24 24h5v5h7v7H24v-5M36 24v2" />
                  <path
                    d="M8 8h4v4H8zM28 8h4v4h-4zM8 28h4v4H8z"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              </span>
              <p>
                {status === "opening"
                  ? "Abrindo a consulta"
                  : status === "starting"
                    ? "Permita o acesso à câmera"
                    : "A ficha do item, em uma leitura"}
              </p>
              <small>
                {status === "opening"
                  ? "Aguarde enquanto abrimos a consulta."
                  : status === "starting"
                    ? "Confirme a permissão no navegador para começar."
                    : "Ative a câmera e aponte para a etiqueta do acervo."}
              </small>
            </div>
          )}
          {status === "scanning" && (
            <p className={styles.scanHint}>
              Posicione o QR Code dentro da moldura
            </p>
          )}
        </div>
        <div className={styles.cameraToolbar}>
          <p
            className={styles.status}
            data-active={status === "scanning"}
            role="status"
            aria-live="polite"
          >
            <span className={styles.statusDot} aria-hidden="true" />
            {statusText}
          </p>
          {active ? (
            <button
              type="button"
              className={adminStyles.secondaryButton}
              onClick={() => {
                stopCamera();
                setStatus("idle");
              }}
            >
              <AdminIcon name="close" />
              {status === "starting" ? "Cancelar ativação" : "Desligar câmera"}
            </button>
          ) : (
            <button
              type="button"
              className={adminStyles.primaryButton}
              disabled={status === "opening"}
              onClick={() => void startCamera()}
            >
              {error ? "Tentar novamente" : "Ativar câmera"}
              <AdminIcon name="arrow" />
            </button>
          )}
        </div>
        {error && (
          <div className={styles.error}>
            <p role="alert">{error}</p>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => codeRef.current?.focus()}
            >
              Buscar pelo código <AdminIcon name="arrow" />
            </button>
          </div>
        )}
        <div className={styles.note}>
          <AdminIcon name="lock" />
          <p>
            A câmera só é ativada com sua autorização. As imagens são
            processadas no dispositivo e não são enviadas ao servidor.
          </p>
        </div>
      </section>
      <aside
        className={styles.side}
        aria-label="Busca alternativa e orientações"
      >
        <section
          className={`${adminStyles.panel} ${styles.manual}`}
          aria-labelledby="code-title"
        >
          <div className={styles.heading}>
            <span className={styles.searchIcon}>
              <AdminIcon name="search" />
            </span>
            <span className={styles.badge}>02 / Código</span>
          </div>
          <h2 id="code-title">Está sem câmera?</h2>
          <p className={styles.description}>
            Encontre o item pelo código de registro impresso na etiqueta.
          </p>
          <form onSubmit={search} className={styles.form}>
            <label htmlFor="item-record-code">Código de registro</label>
            <input
              ref={codeRef}
              id="item-record-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={80}
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="Ex.: MF-000001"
              aria-describedby="code-hint"
              disabled={status === "opening"}
              enterKeyHint="search"
            />
            <p id="code-hint" className={styles.inputHint}>
              Na etiqueta, procure o código junto ao nome do item.
            </p>
            <button
              type="submit"
              className={adminStyles.secondaryButton}
              disabled={!code.trim() || status === "opening"}
            >
              <AdminIcon name="search" />
              Buscar no acervo
            </button>
          </form>
        </section>
        <section className={styles.tips} aria-labelledby="tips-title">
          <h2 id="tips-title">Para uma boa leitura</h2>
          <ol>
            <li>
              <span>1</span>
              <div>
                <strong>Enquadre a etiqueta</strong>
                <p>Mantenha o QR Code inteiro dentro da moldura.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Ajuste a posição</strong>
                <p>Evite reflexos e aproxime ou afaste a câmera até focar.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Aguarde a consulta</strong>
                <p>
                  O item abre automaticamente quando o código é reconhecido.
                </p>
              </div>
            </li>
          </ol>
          <p className={styles.nativeTip}>
            <AdminIcon name="info" />
            <span>
              Você também pode ler a etiqueta pela câmera nativa do celular.
            </span>
          </p>
        </section>
      </aside>
    </div>
  );
}
