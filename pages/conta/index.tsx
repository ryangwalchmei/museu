import Head from "next/head";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useTheme } from "components/theme-provider";
import AdminIcon from "components/admin/icons";
import EmailSettings from "components/account/email-settings";
import PasswordSettings from "components/account/password-settings";
import SessionSettings from "components/account/session-settings";
import { canAccessAdmin } from "lib/admin/types";
import { accountFetch, type AccountProfile } from "lib/account";
import requireAccount from "lib/require-account";
import adminStyles from "styles/admin.module.css";
import styles from "styles/account.module.css";

export const getServerSideProps = requireAccount;

type Tab = "profile" | "email" | "password" | "sessions" | "access";
type Feedback = { text: string; error?: boolean } | null;
const tabs = ["profile", "email", "password", "sessions", "access"] as const;
function profileDraft(profile: AccountProfile) {
  return {
    username: profile.username,
    phone: profile.phone ?? "",
    address: profile.address ?? "",
  };
}
function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}
function date(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeZone: "America/Fortaleza",
  }).format(new Date(value));
}
function Message({ feedback }: { feedback: Feedback }) {
  return feedback ? (
    <p
      className={feedback.error ? styles.error : styles.notice}
      role={feedback.error ? "alert" : "status"}
    >
      <AdminIcon name={feedback.error ? "info" : "check"} />
      {feedback.text}
    </p>
  ) : null;
}

export default function AccountPage() {
  const { light } = useTheme();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [draft, setDraft] = useState({ username: "", phone: "", address: "" });
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [formFeedback, setFormFeedback] = useState<Feedback>(null);
  const [photoFeedback, setPhotoFeedback] = useState<Feedback>(null);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [busy, setBusy] = useState("");
  const [securityBusy, setSecurityBusy] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [passwordResult, setPasswordResult] = useState<{
    noticeSent: boolean;
  } | null>(null);
  const [tab, setTab] = useState<Tab>("profile");
  const [search, setSearch] = useState("");
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const lock = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const usernameInput = useRef<HTMLInputElement>(null);
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const dirty =
    !!profile &&
    (draft.username !== profile.username ||
      draft.phone !== (profile.phone ?? "") ||
      draft.address !== (profile.address ?? ""));
  const usernameInvalid = !/^[a-zA-Z0-9_]{1,30}$/.test(draft.username.trim());

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await accountFetch<AccountProfile>("", {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        });
        if (controller.signal.aborted) return;
        setProfile(result);
        setDraft(profileDraft(result));
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function run(action: string, operation: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(action);
    const feedback = action === "save" ? setFormFeedback : setPhotoFeedback;
    feedback(null);
    try {
      await operation();
    } catch (error) {
      feedback({
        error: true,
        text:
          error instanceof Error && error.name !== "TimeoutError"
            ? error.message
            : "Não foi possível concluir. Tente novamente.",
      });
    } finally {
      lock.current = false;
      setBusy("");
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUsernameTouched(true);
    if (usernameInvalid) {
      usernameInput.current?.focus();
      return;
    }
    if (!dirty) return;
    void run("save", async () => {
      const result = await accountFetch<AccountProfile>("", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      setProfile(result);
      setDraft(profileDraft(result));
      setFormFeedback({
        text: "Alterações salvas. Seu perfil está atualizado.",
      });
    });
  }

  function upload(file: File | undefined) {
    if (!file || lock.current) return;
    if (file.size > 5 * 1024 * 1024) {
      setPhotoFeedback({
        error: true,
        text: "Escolha uma imagem de até 5 MiB.",
      });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoFeedback({
        error: true,
        text: "Escolha uma imagem JPG, PNG ou WebP.",
      });
      return;
    }
    void run("photo", async () => {
      const body = new FormData();
      body.append("file", file);
      setProfile(
        await accountFetch<AccountProfile>("/avatar", { method: "POST", body }),
      );
      setBrokenPhoto(null);
      setPhotoFeedback({ text: "Foto atualizada." });
    });
  }

  function changeField(field: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setFormFeedback(null);
  }
  function tabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (["ArrowRight", "ArrowDown"].includes(event.key))
      next = (index + 1) % tabs.length;
    else if (["ArrowLeft", "ArrowUp"].includes(event.key))
      next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setTab(tabs[next]);
    tabButtons.current[next]?.focus();
  }
  function canLeave() {
    if (securityBusy) return false;
    return (
      !dirty ||
      window.confirm("Você tem alterações não salvas. Deseja sair sem salvar?")
    );
  }
  const query = normalize(search);
  const permissions =
    profile?.permissions.filter((permission) =>
      normalize(
        `${permission.name} ${permission.description} ${permission.module}`,
      ).includes(query),
    ) ?? [];
  const modules = [
    ...new Set(permissions.map((permission) => permission.module)),
  ];

  return (
    <div className={adminStyles.shell} data-theme={light ? "light" : "dark"}>
      <Head>
        <title>Minha conta | Museu Flora</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <a className={adminStyles.skipLink} href="#conta">
        Ir para minha conta
      </a>
      <div className={styles.container}>
        <header className={styles.header}>
          <Link
            href="/"
            className={styles.brand}
            onNavigate={(event) => {
              if (!canLeave()) event.preventDefault();
            }}
          >
            <AdminIcon name="museum" />
            <span>
              Museu Flora<small>MEMÓRIA QUE FLORESCE</small>
            </span>
          </Link>
          <nav aria-label="Navegação da conta">
            {profile &&
              canAccessAdmin(
                profile.permissions.map((permission) => permission.code),
              ) && (
                <Link
                  href="/admin"
                  onNavigate={(event) => {
                    if (!canLeave()) event.preventDefault();
                  }}
                >
                  Administração
                </Link>
              )}
            <Link
              href="/"
              onNavigate={(event) => {
                if (!canLeave()) event.preventDefault();
              }}
            >
              <AdminIcon name="back" /> Voltar ao museu
            </Link>
          </nav>
        </header>
        <main id="conta" className={styles.main}>
          <div className={styles.heading}>
            <div>
              <p>SEU ESPAÇO NO MUSEU</p>
              <h1>Minha conta</h1>
              <span>Cuide dos seus dados e conheça seu acesso.</span>
            </div>
            {profile && !passwordResult && !signedOut && (
              <span className={styles.status}>
                <i aria-hidden="true" /> Conta ativa
              </span>
            )}
          </div>
          {passwordResult || signedOut ? (
            <section
              className={`${styles.card} ${styles.passwordSuccess}`}
              aria-labelledby="account-success-title"
            >
              <AdminIcon name="check" />
              <h2 id="account-success-title" tabIndex={-1}>
                {passwordResult
                  ? "Senha alterada com sucesso"
                  : "Você saiu da conta"}
              </h2>
              <p>
                {passwordResult
                  ? "Suas sessões foram encerradas. Entre novamente com sua nova senha para continuar."
                  : "Os acessos selecionados foram encerrados. Entre novamente para continuar."}
              </p>
              {passwordResult && !passwordResult.noticeSent && (
                <p className={styles.error} role="status">
                  Sua senha foi alterada, mas não foi possível enviar o aviso
                  por e-mail.
                </p>
              )}
              <Link
                href="/auth/login?retorno=%2Fconta"
                className={styles.primary}
              >
                {passwordResult
                  ? "Entrar com a nova senha"
                  : "Entrar novamente"}
                <AdminIcon name="arrow" />
              </Link>
            </section>
          ) : loading ? (
            <div className={styles.loading} role="status">
              <span className={styles.loadingDot} />
              Carregando sua conta…
            </div>
          ) : loadError ? (
            <div className={styles.loadError} role="alert">
              <AdminIcon name="info" />
              <h2>Não foi possível carregar sua conta</h2>
              <p>Verifique sua conexão e tente novamente.</p>
              <button
                className={styles.secondary}
                onClick={() => {
                  setLoadError(false);
                  setLoading(true);
                  setRetry((value) => value + 1);
                }}
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            profile && (
              <div className={styles.grid}>
                <aside className={styles.sidebar} aria-label="Resumo da conta">
                  <div className={styles.identity}>
                    <span className={styles.identityLabel}>
                      BEM-VINDO À SUA CONTA
                    </span>
                    <h2>{profile.username}</h2>
                    <p>{profile.email}</p>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Seções da conta"
                    className={styles.tabs}
                  >
                    {tabs.map((item, index) => (
                      <button
                        key={item}
                        ref={(node) => {
                          tabButtons.current[index] = node;
                        }}
                        disabled={!!busy || securityBusy}
                        role="tab"
                        id={`tab-${item}`}
                        aria-selected={tab === item}
                        aria-controls={`panel-${item}`}
                        tabIndex={tab === item ? 0 : -1}
                        onClick={() => setTab(item)}
                        onKeyDown={(event) => tabKey(event, index)}
                      >
                        <AdminIcon
                          name={
                            item === "profile"
                              ? "edit"
                              : item === "email"
                                ? "mail"
                                : item === "sessions"
                                  ? "devices"
                                  : "lock"
                          }
                        />
                        <span>
                          {item === "profile"
                            ? "Meu perfil"
                            : item === "email"
                              ? "E-mail"
                              : item === "password"
                                ? "Senha"
                                : item === "sessions"
                                  ? "Sessões"
                                  : "Acesso e permissões"}
                        </span>
                        {item === "profile" && dirty ? (
                          <i
                            className={styles.dirtyDot}
                            aria-label="Alterações não salvas"
                          />
                        ) : (
                          <AdminIcon name="chevron" />
                        )}
                      </button>
                    ))}
                  </div>
                  <dl className={styles.metadata}>
                    <div>
                      <dt>Função no museu</dt>
                      <dd>{profile.role ?? "Permissões individuais"}</dd>
                    </div>
                    <div>
                      <dt>Membro desde</dt>
                      <dd>{date(profile.created_at)}</dd>
                    </div>
                  </dl>
                </aside>
                <div className={styles.content}>
                  <section
                    className={styles.card}
                    id="panel-profile"
                    role="tabpanel"
                    aria-labelledby="tab-profile"
                    hidden={tab !== "profile"}
                    tabIndex={0}
                  >
                    <div className={styles.sectionHeading}>
                      <h2>Meu perfil</h2>
                      <p>É assim que você se identifica no Museu Flora.</p>
                    </div>
                    <div className={styles.photoSection}>
                      <div className={styles.photoRow}>
                        <div className={styles.avatar}>
                          {profile.avatar_url &&
                          brokenPhoto !== profile.avatar_url ? (
                            // Private avatar URLs require the browser's authenticated request.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={profile.avatar_url}
                              alt={`Foto de ${profile.username}`}
                              referrerPolicy="no-referrer"
                              onError={() => setBrokenPhoto(profile.avatar_url)}
                            />
                          ) : (
                            <span aria-label="Foto não definida">
                              {profile.username.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className={styles.photoInfo}>
                          <h3>Foto de perfil</h3>
                          <p>JPG, PNG ou WebP · até 5 MiB</p>
                          <div className={styles.photoActions}>
                            <input
                              ref={fileInput}
                              className={styles.fileInput}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              aria-label="Selecionar foto de perfil"
                              disabled={!!busy}
                              onChange={(event) => {
                                upload(event.target.files?.[0]);
                                event.target.value = "";
                              }}
                            />
                            <button
                              className={styles.secondary}
                              disabled={!!busy}
                              type="button"
                              onClick={() => fileInput.current?.click()}
                            >
                              <AdminIcon name="upload" />
                              {busy === "photo"
                                ? "Enviando…"
                                : profile.avatar_url
                                  ? "Alterar foto"
                                  : "Adicionar foto"}
                            </button>
                            {profile.avatar_url && (
                              <button
                                className={styles.textButton}
                                disabled={!!busy}
                                type="button"
                                onClick={() =>
                                  void run("remove", async () => {
                                    setProfile(
                                      await accountFetch<AccountProfile>(
                                        "/avatar",
                                        { method: "DELETE" },
                                      ),
                                    );
                                    setPhotoFeedback({
                                      text: "Foto removida.",
                                    });
                                  })
                                }
                              >
                                {busy === "remove"
                                  ? "Removendo…"
                                  : "Remover foto"}
                              </button>
                            )}
                          </div>
                          <small>A foto é salva automaticamente.</small>
                        </div>
                      </div>
                      <Message feedback={photoFeedback} />
                    </div>
                    <form
                      onSubmit={save}
                      noValidate
                      aria-busy={busy === "save"}
                    >
                      <fieldset disabled={!!busy} className={styles.fields}>
                        <legend>Informações pessoais</legend>
                        <label>
                          Nome de usuário{" "}
                          <span className={styles.required} aria-hidden="true">
                            *
                          </span>
                          <input
                            ref={usernameInput}
                            name="username"
                            autoComplete="username"
                            value={draft.username}
                            required
                            maxLength={30}
                            onChange={(event) =>
                              changeField("username", event.target.value)
                            }
                            onBlur={() => setUsernameTouched(true)}
                            aria-invalid={usernameTouched && usernameInvalid}
                            aria-describedby="username-hint"
                          />
                          <small
                            id="username-hint"
                            className={
                              usernameTouched && usernameInvalid
                                ? styles.fieldError
                                : undefined
                            }
                          >
                            {usernameTouched && usernameInvalid
                              ? "Use de 1 a 30 letras, números ou sublinhados, sem espaços."
                              : "Até 30 letras, números ou sublinhados."}
                          </small>
                        </label>
                        <label>
                          Telefone{" "}
                          <span className={styles.optional}>Opcional</span>
                          <input
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            maxLength={30}
                            placeholder="(00) 00000-0000"
                            value={draft.phone}
                            onChange={(event) =>
                              changeField("phone", event.target.value)
                            }
                          />
                          <small>Inclua o código de área (DDD).</small>
                        </label>
                        <label className={styles.full}>
                          Endereço{" "}
                          <span className={styles.optional}>Opcional</span>
                          <textarea
                            name="address"
                            autoComplete="street-address"
                            maxLength={2000}
                            rows={3}
                            placeholder="Rua, número, bairro, cidade e estado"
                            value={draft.address}
                            onChange={(event) =>
                              changeField("address", event.target.value)
                            }
                          />
                        </label>
                        <div className={styles.readonly}>
                          <div className={styles.emailIcon}>
                            <AdminIcon name="lock" />
                          </div>
                          <div>
                            <span>E-mail da conta</span>
                            <strong>{profile.email}</strong>
                            <button
                              type="button"
                              className={styles.emailLink}
                              onClick={() => {
                                setTab("email");
                                tabButtons.current[1]?.focus();
                              }}
                            >
                              Alterar e-mail
                            </button>
                            <small>Usado para entrar no museu.</small>
                          </div>
                        </div>
                      </fieldset>
                      <Message feedback={formFeedback} />
                      <div className={styles.formFooter}>
                        <span className={dirty ? styles.pending : undefined}>
                          {dirty ? (
                            <i className={styles.dirtyDot} aria-hidden="true" />
                          ) : (
                            <AdminIcon name="check" />
                          )}
                          {dirty ? "Alterações não salvas" : "Tudo atualizado"}
                        </span>
                        <div className={styles.formActions}>
                          {dirty && (
                            <button
                              className={styles.secondary}
                              type="button"
                              disabled={!!busy}
                              onClick={() => {
                                setDraft(profileDraft(profile));
                                setUsernameTouched(false);
                                setFormFeedback({
                                  text: "Alterações descartadas.",
                                });
                              }}
                            >
                              Descartar
                            </button>
                          )}
                          <button
                            className={styles.primary}
                            disabled={!!busy || !dirty}
                            type="submit"
                          >
                            {busy === "save"
                              ? "Salvando…"
                              : "Salvar alterações"}
                            <AdminIcon name="check" />
                          </button>
                        </div>
                      </div>
                    </form>
                  </section>
                  <section
                    className={styles.card}
                    id="panel-email"
                    role="tabpanel"
                    aria-labelledby="tab-email"
                    hidden={tab !== "email"}
                    tabIndex={0}
                  >
                    {tab === "email" && <EmailSettings email={profile.email} />}
                  </section>
                  <section
                    className={styles.card}
                    id="panel-password"
                    role="tabpanel"
                    aria-labelledby="tab-password"
                    hidden={tab !== "password"}
                    tabIndex={0}
                  >
                    {tab === "password" && (
                      <PasswordSettings
                        changedAt={profile.password_changed_at}
                        hasUnsavedProfile={dirty}
                        onBusyChange={setSecurityBusy}
                        onEditProfile={() => {
                          setTab("profile");
                          tabButtons.current[0]?.focus();
                        }}
                        onSuccess={(noticeSent) => {
                          setPasswordResult({ noticeSent });
                          requestAnimationFrame(() =>
                            document
                              .getElementById("account-success-title")
                              ?.focus(),
                          );
                        }}
                      />
                    )}
                  </section>
                  <section
                    className={styles.card}
                    id="panel-sessions"
                    role="tabpanel"
                    aria-labelledby="tab-sessions"
                    hidden={tab !== "sessions"}
                    tabIndex={0}
                  >
                    {tab === "sessions" && (
                      <SessionSettings
                        hasUnsavedProfile={dirty}
                        onBusyChange={setSecurityBusy}
                        onEditProfile={() => {
                          setTab("profile");
                          tabButtons.current[0]?.focus();
                        }}
                        onSignedOut={() => {
                          setSignedOut(true);
                          requestAnimationFrame(() =>
                            document
                              .getElementById("account-success-title")
                              ?.focus(),
                          );
                        }}
                      />
                    )}
                  </section>
                  <section
                    className={styles.card}
                    id="panel-access"
                    role="tabpanel"
                    aria-labelledby="tab-access"
                    hidden={tab !== "access"}
                    tabIndex={0}
                  >
                    <div className={styles.sectionHeading}>
                      <h2>Acesso e permissões</h2>
                      <p>Veja o que sua conta pode fazer no museu.</p>
                    </div>
                    <div className={styles.accessSummary}>
                      <div className={styles.accessIcon}>
                        <AdminIcon name="lock" />
                      </div>
                      <div>
                        <span>Sua função</span>
                        <strong>
                          {profile.role ?? "Permissões individuais"}
                        </strong>
                      </div>
                      <span className={styles.permissionTotal}>
                        {profile.permissions.length}{" "}
                        {profile.permissions.length === 1
                          ? "permissão"
                          : "permissões"}
                      </span>
                    </div>
                    <div className={styles.search}>
                      <label htmlFor="permission-search">
                        Buscar permissão
                      </label>
                      <div className={styles.searchInput}>
                        <AdminIcon name="search" />
                        <input
                          id="permission-search"
                          type="search"
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Busque por ação ou área do museu"
                        />
                        {search && (
                          <button
                            type="button"
                            aria-label="Limpar busca"
                            onClick={() => setSearch("")}
                          >
                            <AdminIcon name="close" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className={styles.count} role="status">
                      {query
                        ? `${permissions.length} ${permissions.length === 1 ? "permissão encontrada" : "permissões encontradas"}`
                        : `Permissões organizadas em ${modules.length} ${modules.length === 1 ? "área" : "áreas"}`}
                    </p>
                    <div className={styles.permissionGroups}>
                      {modules.map((module) => (
                        <details
                          className={styles.permissions}
                          key={`${module}-${query}`}
                          open={query ? true : undefined}
                        >
                          <summary>
                            <span>{module}</span>
                            <span className={styles.moduleCount}>
                              {
                                permissions.filter(
                                  (permission) => permission.module === module,
                                ).length
                              }
                            </span>
                            <AdminIcon name="chevron" />
                          </summary>
                          <ul>
                            {permissions
                              .filter(
                                (permission) => permission.module === module,
                              )
                              .map((permission) => (
                                <li key={permission.code}>
                                  <AdminIcon name="check" />
                                  <div>
                                    <strong>{permission.name}</strong>
                                    <p>{permission.description}</p>
                                  </div>
                                </li>
                              ))}
                          </ul>
                        </details>
                      ))}
                    </div>
                    {!permissions.length && (
                      <div className={styles.empty}>
                        <AdminIcon name="search" />
                        <h3>
                          {query
                            ? "Nenhuma permissão encontrada"
                            : "Nenhuma permissão para exibir"}
                        </h3>
                        <p>
                          {query
                            ? "Tente outra palavra, como o nome de uma área do museu."
                            : "As permissões atribuídas à sua conta aparecerão aqui."}
                        </p>
                        {query && (
                          <button
                            className={styles.secondary}
                            onClick={() => setSearch("")}
                          >
                            Limpar busca
                          </button>
                        )}
                      </div>
                    )}
                    <div className={styles.accessHelp}>
                      <AdminIcon name="info" />
                      <p>
                        Precisa de outro acesso? Fale com a administração do
                        museu para solicitar um ajuste nas suas permissões.
                      </p>
                    </div>
                  </section>
                </div>
              </div>
            )
          )}
        </main>
        <footer className={styles.footer}>
          <span>Museu Flora</span>
          <span>Memória que floresce</span>
        </footer>
      </div>
    </div>
  );
}
