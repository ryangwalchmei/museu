import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { isRoleRecord, type RoleRecord } from "lib/admin/roles";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import InvitationPermissionChanges from "components/admin/invitation-permission-changes";
import FeatureChecklist from "components/admin/feature-checklist";
import useRoles from "hooks/use-roles";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { canDelegateFeature, roleFeatures } from "lib/admin/roles";
import { isInvitationRecord } from "lib/admin/invitations";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "invitation-person",
    title: "Pessoa convidada",
    description: "Informe o e-mail que receberá o convite para criar a conta.",
  },
  {
    id: "invitation-access",
    title: "Papel e permissões",
    description:
      "Escolha o acesso inicial e revise as permissões que serão concedidas.",
  },
];

export default function InvitationForm({
  enhanced = false,
  viewerFeatures,
}: {
  enhanced?: boolean;
  viewerFeatures: string[];
}) {
  const router = useRouter();
  const canReadRoles = viewerFeatures.includes("read:roles");
  const { roles, loading, error: rolesError, reload } = useRoles(canReadRoles);
  const [email, setEmail] = useState("");
  const [createdRoles, setCreatedRoles] = useState<RoleRecord[]>([]);
  const [roleId, setRoleId] = useState("");
  const [additionalFeatures, setAdditionalFeatures] = useState<string[]>([]);
  const [excludedFeatures, setExcludedFeatures] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const available = [
    ...roles,
    ...createdRoles.filter(
      (role) => !roles.some((existing) => existing.id === role.id),
    ),
  ].filter((role) =>
    role.features.every((code) => canDelegateFeature(viewerFeatures, code)),
  );
  const selected = available.find((role) => role.id === roleId);

  const availableFeatures = roleFeatures.filter((code) =>
    canDelegateFeature(viewerFeatures, code),
  );
  const effectiveFeatures = [
    ...(selected?.features ?? []),
    ...additionalFeatures,
  ].filter((code) => !excludedFeatures.includes(code));

  function resetPermissions() {
    setAdditionalFeatures([]);
    setExcludedFeatures([]);
  }

  function changePermissions(features: string[]) {
    if (!selected) return;
    setAdditionalFeatures(
      features.filter((code) => !selected.features.includes(code)),
    );
    setExcludedFeatures(
      selected.features.filter((code) => !features.includes(code)),
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || uncertain || !selected) return;
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      const signal = AbortSignal.timeout(20000);
      const viewer = await verifyAdminSession(signal, "create:user");
      if (
        ![
          ...selected.features,
          ...additionalFeatures,
          ...excludedFeatures,
        ].every((code) => canDelegateFeature(viewer.features, code))
      )
        throw new AdminRequestError(
          "Você não pode conceder as permissões deste papel. Atualize a página.",
          403,
        );
      sent = true;
      const response = await fetch("/api/v1/user-invitations", {
        method: "POST",
        credentials: "same-origin",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          role_id: roleId,
          additional_features: additionalFeatures,
          excluded_features: excludedFeatures,
        }),
      });
      if (response.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (response.status >= 500) throw new Error("Envio não confirmado.");
      const data = await response.json();
      if (!response.ok)
        throw new AdminRequestError(
          `${data.message || "Não foi possível enviar o convite."} ${data.action || ""}`,
          response.status,
        );
      if (!isInvitationRecord(data)) throw new Error("Resposta inválida.");
      await router.push("/admin/convites?sent=1");
    } catch (failure) {
      const unknownResult = sent && !(failure instanceof AdminRequestError);
      setUncertain(unknownResult);
      setError(
        unknownResult
          ? "Não foi possível confirmar o envio. Consulte os convites antes de tentar novamente."
          : failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível conectar. Tente novamente.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <form
      className={`${styles.panel} ${enhanced ? ui.form : ""}`}
      onSubmit={submit}
      aria-busy={saving}
    >
      <div
        className={
          enhanced ? ui.formBody : `${styles.formBody} ${styles.roleFormBody}`
        }
      >
        <p>
          Informe o e-mail e escolha o acesso inicial. A pessoa receberá um link
          válido por 48 horas para preencher seus dados e definir a própria
          senha.
        </p>
        {!canReadRoles && (
          <p role="alert" className={styles.errorNotice}>
            Você precisa de permissão para consultar papéis antes de enviar um
            convite.
          </p>
        )}
        {error && (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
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
            <label htmlFor="invitation-email">E-mail *</label>
            <input
              id="invitation-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={saving || uncertain}
            />
          </div>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[1]}
          number={2}
        >
          <div className={styles.field}>
            <RelationshipPicker
              resource="roles"
              features={viewerFeatures}
              name="role_id"
              label="Papel *"
              hint="Pesquise ou cadastre um papel com as permissões necessárias."
              placeholder="Pesquisar papel…"
              value={roleId}
              options={available.map((role) => ({
                id: role.id,
                searchTerms: recordSearchTerms(role),
                label: role.name,
              }))}
              onChange={(value) => {
                setRoleId(value);
                resetPermissions();
              }}
              onCreated={(record) => {
                if (isRoleRecord(record))
                  setCreatedRoles((current) => [...current, record]);
              }}
              ready={canReadRoles && !loading && !rolesError}
              disabled={saving || uncertain}
            />
            <p>
              São exibidos apenas os papéis cujas permissões você pode conceder.
              Ao trocar o papel, os ajustes individuais serão reiniciados.
            </p>
          </div>
          {rolesError && (
            <div role="alert">
              <p>{rolesError}</p>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={reload}
              >
                Tentar novamente
              </button>
            </div>
          )}
          {!loading &&
            !rolesError &&
            canReadRoles &&
            available.length === 0 && (
              <p>
                Nenhum papel disponível para atribuição. Solicite a revisão das
                suas permissões.
              </p>
            )}
          {selected && (
            <section
              className={styles.invitationPermissions}
              aria-label="Permissões individuais"
            >
              <div>
                <h2>Permissões do convidado</h2>
                <p>
                  O papel <strong>{selected.name}</strong> é a base do acesso.
                  Marque para adicionar permissões ou desmarque para removê-las
                  somente deste convidado.
                </p>
                {selected.description && <p>{selected.description}</p>}
              </div>
              <p role="status" className={styles.featuresHelp}>
                Permissões no acesso final: {effectiveFeatures.length} ·
                Adicionadas: {additionalFeatures.length} · Removidas:{" "}
                {excludedFeatures.length}
              </p>
              <details
                key={roleId}
                className={styles.invitationPermissionDetails}
              >
                <summary>Personalizar permissões individuais</summary>
                <FeatureChecklist
                  codes={availableFeatures}
                  selected={effectiveFeatures}
                  viewerFeatures={viewerFeatures}
                  onChange={changePermissions}
                  disabled={saving || uncertain}
                />
              </details>
              {(additionalFeatures.length > 0 ||
                excludedFeatures.length > 0) && (
                <>
                  <InvitationPermissionChanges
                    additionalFeatures={additionalFeatures}
                    excludedFeatures={excludedFeatures}
                  />
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={resetPermissions}
                    disabled={saving || uncertain}
                  >
                    Restaurar permissões do papel
                  </button>
                </>
              )}
            </section>
          )}
        </AdminFormSection>
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : (
          <Link href="/admin/convites" className={styles.secondaryButton}>
            {uncertain ? "Conferir convites" : "Cancelar"}
          </Link>
        )}
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={saving || uncertain || !selected || !email.trim()}
        >
          {saving ? "Enviando…" : "Enviar convite"}
        </button>
      </div>
    </form>
  );
}
