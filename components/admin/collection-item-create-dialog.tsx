import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyEmbeddedAdminAction } from "lib/admin/client";
import { isCollectionItemRecord } from "lib/admin/collection-items";
import { entryResponseError } from "lib/admin/entry-records";
import type { CollectionItemRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function CollectionItemCreateDialog({
  initialTitle,
  contextLabel = "entrada",
  onClose,
  onSaved,
}: {
  initialTitle: string;
  contextLabel?: string;
  onClose: () => void;
  onSaved: (item: CollectionItemRecord) => void;
}) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    if (!title) {
      setError("Informe o título do item.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyEmbeddedAdminAction(
        AbortSignal.timeout(15000),
        "create:collection_items",
      );
      sent = true;
      const response = await fetch("/api/v1/collection_items", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          object_name: String(data.get("object_name") ?? "").trim() || null,
          description: String(data.get("description") ?? "").trim() || null,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isCollectionItemRecord(saved)) throw new Error();
      onSaved(saved);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o cadastro. Volte aos itens e atualize a consulta antes de tentar cadastrar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <AdminDialog
      titleId="entry-create-item-title"
      initialFocus={heading}
      busy={saving}
      onClose={onClose}
    >
      <form onSubmit={submit} aria-busy={saving}>
        <div className={styles.formBody}>
          <h2 id="entry-create-item-title" ref={heading} tabIndex={-1}>
            Cadastrar item do acervo
          </h2>
          <p>
            Faça o cadastro inicial e complete a catalogação depois. O item será
            criado como rascunho, sem incorporação, e selecionado no vínculo
            desta {contextLabel}.
          </p>
          {error && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.fieldError}
            >
              {error}
            </p>
          )}
          <fieldset
            className={styles.entryItemFields}
            disabled={saving || uncertain}
          >
            <div className={styles.field}>
              <label htmlFor="entry-new-item-title">Título *</label>
              <input
                id="entry-new-item-title"
                name="title"
                defaultValue={initialTitle}
                required
                maxLength={255}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="entry-new-item-object">Nome do objeto</label>
              <input
                id="entry-new-item-object"
                name="object_name"
                maxLength={150}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="entry-new-item-description">Descrição</label>
              <textarea
                id="entry-new-item-description"
                name="description"
                rows={3}
                maxLength={2000}
              />
            </div>
          </fieldset>
        </div>
        <div className={styles.formFooter}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={onClose}
          >
            Voltar ao vínculo
          </button>
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={saving || uncertain}
          >
            {saving ? "Cadastrando…" : "Cadastrar e selecionar"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
