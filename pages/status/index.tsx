import Head from "next/head";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ThemeToggle from "components/theme-toggle";
import { useTheme } from "components/theme-provider";
import type { ApplicationStatus } from "models/status/types";
import styles from "styles/status.module.css";

const services = {
  application: {
    name: "Aplicação",
    description: "Resposta da API do Museu Flora.",
  },
  database: {
    name: "Banco de dados",
    description: "Conexão e consulta ao PostgreSQL.",
  },
  email: {
    name: "Servidor de e-mails",
    description: "Conexão e autenticação SMTP, sem enviar mensagens.",
  },
  storage: {
    name: "Armazenamento",
    description: "Acesso ao bucket de arquivos, sem criar ou excluir objetos.",
  },
};

export default function StatusPage() {
  const { light, toggleTheme } = useTheme();
  const [snapshot, setSnapshot] = useState<ApplicationStatus | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/v1/status", {
        cache: "no-store",
        signal: controller.signal,
      });
      const body = await response.json();
      if (
        (response.status !== 200 && response.status !== 503) ||
        !body.dependencies ||
        !body.updated_at ||
        !["operational", "degraded"].includes(body.status)
      )
        throw new Error();
      setSnapshot(body);
    } catch {
      if (activeRequest.current !== controller) return;
      setError(
        "Não foi possível consultar o status. Tente atualizar novamente.",
      );
    } finally {
      clearTimeout(timeout);
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setPending(false);
      }
    }
  }, []);

  useEffect(() => {
    const initialRefresh = setTimeout(() => void refresh(), 0);
    return () => {
      clearTimeout(initialRefresh);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [refresh]);

  return (
    <div className={styles.page} data-theme={light ? "light" : "dark"}>
      <Head>
        <title>Status dos serviços | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <header className={styles.header}>
        <Link href="/">Museu Flora</Link>
        <ThemeToggle
          light={light}
          onToggle={toggleTheme}
          className={styles.themeButton}
        />
      </header>
      <main className={styles.main}>
        <p className={styles.eyebrow}>INFRAESTRUTURA</p>
        <h1>Status dos serviços</h1>
        <p className={styles.intro}>
          Acompanhe a disponibilidade dos serviços que sustentam o Museu Flora.
        </p>
        <section
          className={styles.summary}
          aria-live="polite"
          aria-busy={pending}
        >
          <div>
            <h2>
              {error
                ? "Status não confirmado"
                : !snapshot
                  ? "Consultando os serviços…"
                  : snapshot.status === "operational"
                    ? "Todos os serviços operacionais"
                    : "Alguns serviços precisam de atenção"}
            </h2>
            <p>
              {snapshot ? (
                <>
                  Última verificação:{" "}
                  <time dateTime={snapshot.updated_at}>
                    {new Date(snapshot.updated_at).toLocaleString("pt-BR")}
                  </time>
                </>
              ) : (
                "Aguarde a verificação das dependências."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={pending}
          >
            {pending ? "Verificando…" : "Atualizar status"}
          </button>
        </section>
        {error && (
          <p className={styles.error} role="alert">
            {error}{" "}
            {snapshot &&
              "Os resultados abaixo são da última consulta e podem estar desatualizados."}
          </p>
        )}
        <div className={styles.grid}>
          {Object.entries(services).map(([key, service]) => {
            const dependency =
              snapshot?.dependencies[key as keyof typeof services];
            return (
              <section className={styles.card} key={key}>
                <div className={styles.cardHeading}>
                  <h2>{service.name}</h2>
                  <span
                    className={styles.badge}
                    data-state={
                      error || !dependency ? "unknown" : dependency.status
                    }
                  >
                    {error || !dependency
                      ? "Não confirmado"
                      : dependency.status === "operational"
                        ? "Operacional"
                        : "Indisponível"}
                  </span>
                </div>
                <p>{service.description}</p>
                {dependency && (
                  <dl>
                    {key !== "application" && (
                      <>
                        <dt>Tempo da verificação</dt>
                        <dd>{dependency.response_time_ms} ms</dd>
                      </>
                    )}
                    {dependency.version && (
                      <>
                        <dt>{key === "application" ? "Node.js" : "Versão"}</dt>
                        <dd>{dependency.version}</dd>
                      </>
                    )}
                    {dependency.protocol && (
                      <>
                        <dt>Protocolo</dt>
                        <dd>{dependency.protocol}</dd>
                      </>
                    )}
                    {dependency.region && (
                      <>
                        <dt>Região</dt>
                        <dd>{dependency.region}</dd>
                      </>
                    )}
                    {dependency.opened_connections !== undefined && (
                      <>
                        <dt>Conexões abertas neste banco</dt>
                        <dd>{dependency.opened_connections}</dd>
                      </>
                    )}
                    {dependency.max_connections !== undefined && (
                      <>
                        <dt>Limite de conexões do servidor</dt>
                        <dd>{dependency.max_connections}</dd>
                      </>
                    )}
                  </dl>
                )}
              </section>
            );
          })}
        </div>
        <aside className={styles.note}>
          <h2>Sobre esta verificação</h2>
          <p>
            Os resultados podem ser reutilizados por até 30 segundos. Esta
            página mostra a situação no momento da consulta, sem histórico de
            disponibilidade.
          </p>
          <p>
            A conexão com o servidor de e-mails não garante a entrega na caixa
            de entrada. A consulta ao armazenamento não testa upload ou download
            de arquivos. Detalhes técnicos adicionais aparecem para usuários com
            permissão.
          </p>
        </aside>
        <Link className={styles.back} href="/">
          Voltar para o início
        </Link>
      </main>
    </div>
  );
}
