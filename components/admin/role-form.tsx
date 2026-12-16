import { verifyEmbeddedAdminAction } from "lib/admin/client";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { isRoleRecord, roleFeatures, type RoleRecord } from "lib/admin/roles";
import FeatureChecklist from "./feature-checklist";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "role-identity",
    title: "Identificação do papel",
    description:
      "Dê um nome claro e descreva a responsabilidade deste grupo de acesso.",
  },
  {
    id: "role-permissions",
    title: "Permissões",
    description:
      "Selecione os acessos necessários para as atividades da equipe.",
  },
  {
    id: "role-justification",
    title: "Justificativa da alteração",
    description:
      "Documente o motivo para manter o histórico das decisões de acesso.",
  },
];

export default function RoleForm({
  enhanced = false,
  role,
  viewerFeatures,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  role?: RoleRecord;
  viewerFeatures: string[];
  initialName?: string;
  onSaved?: (record: RoleRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(role?.name ?? initialName);
  const [description, setDescription] = useState(role?.description ?? "");
  const [features, setFeatures] = useState(role?.features ?? []);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    setError("");
    let sent = false;
    try {
      await (onSaved ? verifyEmbeddedAdminAction : verifyAdminSession)(
        AbortSignal.timeout(15000),
        role ? "update:roles" : "create:roles",
      );
      sent = true;
      const response = await fetch(
        role ? `/api/v1/roles/${encodeURIComponent(role.id)}` : "/api/v1/roles",
        {
          method: role ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            features,
            reason: reason.trim(),
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status >= 500) throw new Error();
      const body: unknown = await response.json();
      if (!response.ok) {
        const failure = body as { message?: string; action?: string };
        throw new AdminRequestError(
          `${failure.message || "Não foi possível salvar o papel."} ${failure.action || ""}`.trim(),
          response.status,
        );
      }
      if (!isRoleRecord(body)) throw new Error();
      if (onSaved) onSaved(body);
      else
        await router.push(`/admin/papeis?salvo=${encodeURIComponent(body.id)}`);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o salvamento. Consulte a listagem antes de tentar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form
      className={`${styles.panel} ${enhanced ? ui.form : ""}`}
      onSubmit={submit}
      aria-busy={saving}
    >
      <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
        <div>
          <h2>{role ? "Editar papel" : "Novo papel"}</h2>
          <p>
            Escolha as ações e informações disponíveis para quem receber este
            papel.
          </p>
        </div>
      </div>
      <div
        className={
          enhanced ? ui.formBody : `${styles.formBody} ${styles.roleFormBody}`
        }
      >
        <p className={styles.requiredHint}>
          Os campos marcados com * são obrigatórios.
        </p>
        {role && (
          <p className={styles.featuresHelp}>
            As alterações se aplicam aos usuários vinculados a este papel,
            inclusive nas sessões já abertas. As exclusões individuais serão
            preservadas.
          </p>
        )}
        {role?.is_system && (
          <p className={styles.featuresHelp}>
            Papel do sistema: apenas desenvolvedores podem editá-lo. Suas regras
            de proteção continuam valendo.
          </p>
        )}
        {error && (
          <p
            ref={errorRef}
            role="alert"
            tabIndex={-1}
            className={styles.errorNotice}
          >
            {error}
          </p>
        )}
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[0]}
          number={1}
        >
          <div className={styles.field}>
            <label htmlFor="role-name">Nome do papel *</label>
            <input
              id="role-name"
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving || uncertain}
              placeholder="Ex.: Catalogador"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="role-description">Descrição</label>
            <textarea
              id="role-description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saving || uncertain}
              placeholder="Para quem este papel se destina?"
            />
          </div>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[1]}
          number={2}
        >
          <section aria-label="Permissões do papel">
            <h3>Permissões</h3>
            <p className={styles.featuresHelp}>
              Marque apenas os acessos necessários. As descrições explicam o
              poder de cada feature.
            </p>
            <FeatureChecklist
              codes={roleFeatures}
              selected={features}
              viewerFeatures={viewerFeatures}
              onChange={setFeatures}
              disabled={saving || uncertain}
            />
          </section>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[2]}
          number={3}
        >
          <div className={styles.field}>
            <label htmlFor="role-reason">Justificativa *</label>
            <textarea
              id="role-reason"
              required
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={saving || uncertain}
              aria-describedby="role-reason-hint"
            />
            <p id="role-reason-hint">
              Explique o motivo. A justificativa e o responsável ficam
              registrados na auditoria.
            </p>
          </div>
        </AdminFormSection>
      </div>
      <div className={styles.formFooter}>
        {onCancel ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={onCancel}
          >
            Cancelar
          </button>
        ) : saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Voltar para papéis
          </button>
        ) : (
          <Link href="/admin/papeis" className={styles.secondaryButton}>
            {uncertain ? "Conferir papéis" : "Cancelar"}
          </Link>
        )}
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={saving || uncertain || !name.trim() || !reason.trim()}
        >
          {saving ? "Salvando…" : "Salvar papel"}
        </button>
      </div>
    </form>
  );
}
