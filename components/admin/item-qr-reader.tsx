import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/router";
import type QrScanner from "qr-scanner";
import { cameraErrorMessage, itemQrDestination } from "lib/item-qr-reader";
import adminStyles from "styles/admin.module.css";
import styles from "styles/item-qr-reader.module.css";

export default function ItemQrReader() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const attemptRef = useRef(0);
  const startingRef = useRef(false);
  const [status, setStatus] = useState<
    "idle" | "starting" | "scanning" | "opening"
  >("idle");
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
    scanning: "Aponte a câmera para o QR Code da etiqueta",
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
            <span className={styles.eyebrow}>LEITURA PELA CÂMERA</span>
            <h2 id="camera-title">Encontre o item pela etiqueta</h2>
          </div>
          <span className={styles.badge} data-active={status === "scanning"}>
            {status === "scanning" ? "Câmera ativa" : "QR Code"}
          </span>
        </div>
        <div className={styles.viewport}>
          <video
            ref={videoRef}
            muted
            playsInline
            className={styles.video}
            aria-label="Imagem da câmera para leitura do QR Code"
          />
          {!active && (
            <div className={styles.placeholder}>
              <span className={styles.frame} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <p>
                {status === "opening"
                  ? "Abrindo consulta…"
                  : "Tudo pronto para ler a etiqueta"}
              </p>
              {status !== "opening" && (
                <small>Ative a câmera para começar</small>
              )}
            </div>
          )}
        </div>
        <div className={styles.cameraToolbar}>
          <p className={styles.status} role="status" aria-live="polite">
            {statusText}
          </p>
          <div className={styles.actions}>
            {active ? (
              <button
                type="button"
                className={adminStyles.secondaryButton}
                onClick={() => {
                  stopCamera();
                  setStatus("idle");
                }}
              >
                Desligar câmera
              </button>
            ) : (
              <button
                type="button"
                className={adminStyles.primaryButton}
                disabled={status === "opening"}
                onClick={() => void startCamera()}
              >
                Ativar câmera
              </button>
            )}
          </div>
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <p className={styles.note}>
          A câmera só é ativada com sua autorização. As imagens são processadas
          no dispositivo e não são enviadas ao servidor.
        </p>
      </section>
      <aside className={styles.side}>
        <section className={adminStyles.panel}>
          <span className={styles.eyebrow}>OUTRA FORMA DE ENCONTRAR</span>
          <h2>Buscar pelo código</h2>
          <p>Use o código de registro impresso na etiqueta.</p>
          <form onSubmit={search} className={styles.form}>
            <label htmlFor="item-record-code">Código de registro</label>
            <input
              id="item-record-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={80}
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="Digite o código da etiqueta"
              disabled={status === "opening"}
            />
            <button
              type="submit"
              className={adminStyles.secondaryButton}
              disabled={!code.trim() || status === "opening"}
            >
              Buscar no acervo
            </button>
          </form>
        </section>
        <details className={styles.tips}>
          <summary>Precisa de ajuda com a leitura?</summary>
          <ul>
            <li>Mantenha o QR Code inteiro dentro da imagem.</li>
            <li>Evite reflexos e procure um local iluminado.</li>
            <li>Aproxime ou afaste o celular até a câmera focar.</li>
          </ul>
          <p>
            Também é possível abrir a etiqueta pela câmera nativa do celular.
          </p>
        </details>
      </aside>
    </div>
  );
}
