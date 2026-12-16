import { AdminFeaturesContext } from "./admin-features";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "components/theme-provider";
import ThemeToggle from "components/theme-toggle";
import {
  canAccessAdmin,
  canManageInvitations,
  canViewCollections,
  canViewCollectionItems,
  canViewCategories,
  canViewLocations,
  canViewAgents,
  canViewMaterials,
  canViewMedia,
  canViewDocuments,
  canViewEntryRecords,
  canViewUsers,
  type AdminPageProps,
} from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
import useDialogBackdrop from "hooks/use-dialog-backdrop";

type Props = AdminPageProps & {
  title: string;
  section:
    | "invitations"
    | "roles"
    | "audit_events"
    | "overview"
    | "collections"
    | "collection_items"
    | "categories"
    | "locations"
    | "agents"
    | "materials"
    | "media"
    | "entry_records"
    | "loans"
    | "exhibitions"
    | "acquisitions"
    | "documents"
    | "users";
  children: ReactNode;
};
export default function AdminLayout({
  viewer,
  allowed,
  title,
  section,
  children,
}: Props) {
  const { light, toggleTheme } = useTheme();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      // Read the browser preference after hydration to match the server markup.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(
        localStorage.getItem("museu-admin-menu-collapsed") === "true",
      );
    } catch {
      // The menu remains usable when browser storage is unavailable.
    }
  }, []);
  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem("museu-admin-menu-collapsed", String(next));
    } catch {
      // Saving the preference is optional.
    }
  }
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const logoutLock = useRef(false);

  function closeMenu() {
    dialog.current?.close();
    setMenuOpen(false);
  }
  const backdrop = useDialogBackdrop(closeMenu);
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const media = window.matchMedia("(min-width: 901px)");
    const closeOnDesktop = () => {
      if (media.matches) {
        dialog.current?.close();
        setMenuOpen(false);
      }
    };
    media.addEventListener("change", closeOnDesktop);
    return () => {
      document.body.style.overflow = previous;
      media.removeEventListener("change", closeOnDesktop);
    };
  }, [menuOpen]);

  async function logout() {
    if (logoutLock.current) return;
    logoutLock.current = true;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/v1/sessions", {
        method: "DELETE",
        credentials: "same-origin",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok && response.status !== 401) throw new Error();
      closeMenu();
      await router.replace("/");
    } catch {
      setLogoutError("Não foi possível sair. Tente novamente.");
    } finally {
      logoutLock.current = false;
      setLoggingOut(false);
    }
  }

  const sidebar = (
    <>
      <Link
        href="/admin"
        className={styles.brand}
        onClick={closeMenu}
        aria-label="Museu Flora — Administração"
      >
        <span className={styles.brandMark}>
          <AdminIcon name="museum" />
        </span>
        <span className={styles.brandName}>
          Museu Flora<small>Administração</small>
        </span>
      </Link>
      <nav aria-label="Navegação administrativa" className={styles.navigation}>
        {canAccessAdmin(viewer.features) && (
          <Link
            href="/admin"
            onClick={closeMenu}
            aria-current={section === "overview" ? "page" : undefined}
          >
            <AdminIcon name="overview" />
            <span className={styles.navText}>Visão geral</span>
          </Link>
        )}
        {(canViewCollections(viewer.features) ||
          canViewCollectionItems(viewer.features)) && (
          <p className={styles.navLabel}>ACERVO</p>
        )}
        {canViewCollectionItems(viewer.features) && (
          <Link
            href="/admin/pecas"
            onClick={closeMenu}
            aria-current={section === "collection_items" ? "page" : undefined}
          >
            <AdminIcon name="collections" />
            <span className={styles.navText}>Itens do acervo</span>
          </Link>
        )}
        {canViewCollections(viewer.features) && (
          <Link
            href="/admin/colecoes"
            onClick={closeMenu}
            aria-current={section === "collections" ? "page" : undefined}
          >
            <AdminIcon name="collections" />
            <span className={styles.navText}>Coleções</span>
          </Link>
        )}
        {(canViewEntryRecords(viewer.features) ||
          viewer.features.includes("read:loans") ||
          viewer.features.includes("read:exhibitions") ||
          viewer.features.includes("read:acquisitions")) && (
          <p className={styles.navLabel}>PROCEDIMENTOS</p>
        )}
        {viewer.features.includes("read:acquisitions") && (
          <Link
            href="/admin/aquisicoes"
            onClick={closeMenu}
            aria-current={section === "acquisitions" ? "page" : undefined}
          >
            <AdminIcon name="documents" />
            <span className={styles.navText}>Aquisições</span>
          </Link>
        )}
        {viewer.features.includes("read:exhibitions") && (
          <Link
            href="/admin/exposicoes"
            onClick={closeMenu}
            aria-current={section === "exhibitions" ? "page" : undefined}
          >
            <AdminIcon name="documents" />
            <span className={styles.navText}>Exposições</span>
          </Link>
        )}
        {viewer.features.includes("read:loans") && (
          <Link
            href="/admin/emprestimos"
            onClick={closeMenu}
            aria-current={section === "loans" ? "page" : undefined}
          >
            <AdminIcon name="documents" />
            <span className={styles.navText}>Empréstimos</span>
          </Link>
        )}
        {canViewEntryRecords(viewer.features) && (
          <>
            <Link
              href="/admin/entradas"
              onClick={closeMenu}
              aria-current={section === "entry_records" ? "page" : undefined}
            >
              <AdminIcon name="documents" />
              <span className={styles.navText}>Entradas</span>
            </Link>
          </>
        )}
        {(canViewMedia(viewer.features) ||
          canViewDocuments(viewer.features)) && (
          <p className={styles.navLabel}>ARQUIVOS</p>
        )}
        {canViewMedia(viewer.features) && (
          <Link
            href="/admin/midias"
            onClick={closeMenu}
            aria-current={section === "media" ? "page" : undefined}
          >
            <AdminIcon name="media" />
            <span className={styles.navText}>Mídias</span>
          </Link>
        )}
        {canViewDocuments(viewer.features) && (
          <Link
            href="/admin/documentos"
            onClick={closeMenu}
            aria-current={section === "documents" ? "page" : undefined}
          >
            <AdminIcon name="documents" />
            <span className={styles.navText}>Documentos</span>
          </Link>
        )}
        {(canViewCategories(viewer.features) ||
          canViewLocations(viewer.features) ||
          canViewAgents(viewer.features) ||
          canViewMaterials(viewer.features)) && (
          <p className={styles.navLabel}>CADASTROS</p>
        )}
        {canViewCategories(viewer.features) && (
          <Link
            href="/admin/categorias"
            onClick={closeMenu}
            aria-current={section === "categories" ? "page" : undefined}
          >
            <AdminIcon name="categories" />
            <span className={styles.navText}>Categorias</span>
          </Link>
        )}
        {canViewLocations(viewer.features) && (
          <Link
            href="/admin/localizacoes"
            onClick={closeMenu}
            aria-current={section === "locations" ? "page" : undefined}
          >
            <AdminIcon name="locations" />
            <span className={styles.navText}>Localizações</span>
          </Link>
        )}
        {canViewAgents(viewer.features) && (
          <Link
            href="/admin/agentes"
            onClick={closeMenu}
            aria-current={section === "agents" ? "page" : undefined}
          >
            <AdminIcon name="agents" />
            <span className={styles.navText}>Agentes</span>
          </Link>
        )}
        {canViewMaterials(viewer.features) && (
          <Link
            href="/admin/materiais"
            onClick={closeMenu}
            aria-current={section === "materials" ? "page" : undefined}
          >
            <AdminIcon name="materials" />
            <span className={styles.navText}>Materiais</span>
          </Link>
        )}
        {(canManageInvitations(viewer.features) ||
          viewer.features.includes("read:roles") ||
          canViewUsers(viewer.features) ||
          viewer.features.includes("read:audit_events")) && (
          <p className={styles.navLabel}>ADMINISTRAÇÃO</p>
        )}
        {canViewUsers(viewer.features) && (
          <Link
            href="/admin/usuarios"
            onClick={closeMenu}
            aria-current={section === "users" ? "page" : undefined}
          >
            <AdminIcon name="users" />
            <span className={styles.navText}>Usuários</span>
          </Link>
        )}
        {canManageInvitations(viewer.features) && (
          <Link
            href="/admin/convites"
            onClick={closeMenu}
            aria-current={section === "invitations" ? "page" : undefined}
          >
            <AdminIcon name="users" />
            <span className={styles.navText}>Convites</span>
          </Link>
        )}
        {viewer.features.includes("read:roles") && (
          <Link
            href="/admin/papeis"
            onClick={closeMenu}
            aria-current={section === "roles" ? "page" : undefined}
          >
            <AdminIcon name="users" />
            <span className={styles.navText}>Papéis e permissões</span>
          </Link>
        )}
        {viewer.features.includes("read:audit_events") && (
          <Link
            href="/admin/auditoria"
            aria-current={section === "audit_events" ? "page" : undefined}
            onClick={closeMenu}
            title="Auditoria"
          >
            <AdminIcon name="history" />
            <span className={styles.navText}>Auditoria</span>
          </Link>
        )}
      </nav>
      <div className={styles.sidebarBottom}>
        <Link className={styles.visitLink} href="/" onClick={closeMenu}>
          <AdminIcon name="external" />
          <span className={styles.navText}>Visitar o museu</span>
        </Link>
        <div className={styles.account}>
          <span className={styles.avatar}>
            {viewer.username.slice(0, 2).toUpperCase()}
          </span>
          <span className={styles.accountName}>
            {viewer.username}
            <small>Área administrativa</small>
          </span>
          <button
            className={styles.iconButton}
            onClick={logout}
            disabled={loggingOut}
            aria-label={loggingOut ? "Saindo..." : "Sair da conta"}
            title="Sair da conta"
          >
            <AdminIcon name="logout" />
          </button>
        </div>
        {logoutError && (
          <p className={styles.inlineError} role="alert">
            {logoutError}
          </p>
        )}
      </div>
    </>
  );

  return (
    <>
      <Head>
        <title>{`${title} | Administração · Museu Flora`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div
        className={`${styles.shell} ${collapsed ? styles.sidebarCollapsed : ""}`}
        data-theme={light ? "light" : "dark"}
      >
        <a href="#admin-content" className={styles.skipLink}>
          Ir para o conteúdo
        </a>
        <aside id="admin-sidebar" className={styles.sidebar}>
          {sidebar}
        </aside>
        <dialog
          {...backdrop}
          ref={dialog}
          className={styles.mobileMenu}
          aria-label="Menu de navegação"
          onClose={() => {
            setMenuOpen(false);
            menuButton.current?.focus();
          }}
        >
          <div className={styles.mobileMenuInner}>
            <button
              className={`${styles.iconButton} ${styles.closeMenu}`}
              onClick={closeMenu}
              aria-label="Fechar menu"
            >
              <AdminIcon name="close" />
            </button>
            {sidebar}
          </div>
        </dialog>
        <div className={styles.mainShell}>
          <header className={styles.topbar}>
            <div className={styles.breadcrumb}>
              <button
                type="button"
                className={`${styles.iconButton} ${styles.sidebarToggle}`}
                onClick={toggleSidebar}
                aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
                title={collapsed ? "Expandir menu" : "Recolher menu"}
                aria-expanded={!collapsed}
                aria-controls="admin-sidebar"
              >
                <AdminIcon name={collapsed ? "chevron" : "back"} />
              </button>
              <button
                ref={menuButton}
                className={`${styles.iconButton} ${styles.menuTrigger}`}
                onClick={() => {
                  dialog.current?.showModal();
                  setMenuOpen(true);
                }}
                aria-label="Abrir menu"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
              >
                <AdminIcon name="menu" />
              </button>
              <span>Administração</span>
              <AdminIcon name="chevron" />
              <strong>{title}</strong>
            </div>
            <div className={styles.topbarActions}>
              <span className={styles.privateBadge}>
                <span />
                Área da equipe
              </span>
              <ThemeToggle
                light={light}
                onToggle={toggleTheme}
                className={styles.iconButton}
              />
            </div>
          </header>
          <main id="admin-content" className={styles.content} tabIndex={-1}>
            {allowed ? (
              <AdminFeaturesContext value={viewer.features}>
                {children}
              </AdminFeaturesContext>
            ) : (
              <div className={styles.accessDenied}>
                <span className={styles.emptyIcon}>
                  <AdminIcon name="info" />
                </span>
                <h1>Acesso restrito</h1>
                <p>
                  Sua conta não tem permissão para acessar esta área. Solicite
                  acesso à pessoa responsável pelo museu.
                </p>
                <Link href="/" className={styles.primaryButton}>
                  Voltar ao início
                  <AdminIcon name="arrow" />
                </Link>
              </div>
            )}
          </main>
          <footer className={styles.footer}>
            <span>Museu Flora</span>
            <span>Memória que floresce.</span>
          </footer>
        </div>
      </div>
    </>
  );
}
