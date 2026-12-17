import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { AdminUserRecord } from "lib/admin/types";
import {
  canDelegateFeature,
  canManageCurrentAccess,
  isRoleRecord,
  isUserRoleRecord,
  type RoleRecord,
  type UserRoleRecord,
} from "lib/admin/roles";
import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";
import AdminDialog from "./admin-dialog";
import FeatureChecklist from "./feature-checklist";
import styles from "styles/admin.module.css";

export default function UserRoleDialog({
  user,
  isSelf,
  onClose,
  onSaved,
  onRefresh,
}: {
  user: AdminUserRecord;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const { replace } = useRouter();
  const [data, setData] = useState<{
    access: UserRoleRecord;
    roles: RoleRecord[];
    features: string[];
  } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      try {
        const viewer = await verifyAdminSession(signal, "assign:roles");
        const [accessResponse, rolesResponse] = await Promise.all([
          fetch(`/api/v1/users/${encodeURIComponent(user.username)}/role`, {
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }),
          fetch("/api/v1/roles", {
            credentials: "same-origin",
            cache: "no-store",
            signal,
          }),
        ]);
        if ([accessResponse.status, rolesResponse.status].includes(401))
          throw new AdminRequestError("Sua sessão expirou.", 401);
        if (!accessResponse.ok || !rolesResponse.ok)
          throw new AdminRequestError(
            "Não foi possível consultar as permissões. Verifique seu acesso e atualize a listagem.",
            accessResponse.ok ? rolesResponse.status : accessResponse.status,
          );
        const access: unknown = await accessResponse.json();
        const roles: unknown = await rolesResponse.json();
        if (
          !isUserRoleRecord(access) ||
          access.id !== user.id ||
          !Array.isArray(roles) ||
          !roles.every(isRoleRecord)
        )
          throw new Error();
        if (!controller.signal.aborted)
          setData({ access, roles, features: viewer.features });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar as permissões. Confira sua conexão e atualize a listagem.",
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [user.id, user.username, replace]);

  return (
    <AdminDialog
      titleId="user-role-title"
      descriptionId="user-role-description"
      initialFocus={headingRef}
      busy={saving}
      onClose={onClose}
      className={styles.roleDialog}
    >
      <div className={styles.featuresDialogBody}>
        <h2 id="user-role-title" ref={headingRef} tabIndex={-1}>
          Papel e permissões
        </h2>
        <p id="user-role-description">
          Acessos de <strong>{user.username}</strong>
        </p>
        {error ? (
          <div>
            <p role="alert" className={styles.errorNotice}>
              {error}
            </p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onRefresh}
            >
              Atualizar listagem
            </button>
          </div>
        ) : !data ? (
          <p role="status">Carregando permissões…</p>
        ) : (
          <UserRoleForm
            access={data.access}
            roles={data.roles}
            viewerFeatures={data.features}
            isSelf={isSelf}
            banned={!!user.banned_at || user.features.includes("banned")}
            saving={saving}
            setSaving={setSaving}
            onClose={onClose}
            onSaved={onSaved}
            onRefresh={onRefresh}
          />
        )}
        {!data && (
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
          >
            Fechar
          </button>
        )}
      </div>
    </AdminDialog>
  );
}

function UserRoleForm({
  access,
  roles,
  viewerFeatures,
  isSelf,
  banned,
  saving,
  setSaving,
  onClose,
  onSaved,
  onRefresh,
}: {
  access: UserRoleRecord;
  roles: RoleRecord[];
  viewerFeatures: string[];
  isSelf: boolean;
  banned: boolean;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const [createdRoles, setCreatedRoles] = useState<RoleRecord[]>([]);
  const allRoles = [
    ...roles,
    ...createdRoles.filter(
      (role) => !roles.some((existing) => existing.id === role.id),
    ),
  ];
  const [roleId, setRoleId] = useState(access.role_id ?? "");
  const [exclusions, setExclusions] = useState(access.excluded_features);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const role = allRoles.find((entry) => entry.id === roleId);
  const canManage = canManageCurrentAccess(viewerFeatures, access, roles);
  const canAssign =
    !!role &&
    role.features.every((code) => canDelegateFeature(viewerFeatures, code));
  const effective =
    role?.features.filter((code) => !exclusions.includes(code)) ?? [];
  const dormant = exclusions.filter((code) => !role?.features.includes(code));
  const previous = access.features.filter(
    (code) => featureCatalog[code as FeatureCode]?.kind !== "system",
  );
  const added = effective.filter((code) => !previous.includes(code));
  const removed = previous.filter((code) => !effective.includes(code));
  const changed =
    roleId !== access.role_id ||
    JSON.stringify([...exclusions].sort()) !==
      JSON.stringify([...access.excluded_features].sort());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      lock.current ||
      uncertain ||
      !canManage ||
      !canAssign ||
      !changed ||
      !reason.trim()
    )
      return;
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(AbortSignal.timeout(15000), "assign:roles");
      sent = true;
      const response = await fetch(
        `/api/v1/users/${encodeURIComponent(access.username)}/role`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role_id: roleId,
            excluded_features: exclusions,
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
          `${failure.message || "Não foi possível alterar o acesso."} ${failure.action || ""}`.trim(),
          response.status,
        );
      }
      if (
        !isUserRoleRecord(body) ||
        body.id !== access.id ||
        body.role_id !== roleId
      )
        throw new Error();
      onSaved();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar a alteração. Atualize a listagem e confira o acesso antes de tentar novamente.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className={styles.userRoleForm}>
      {!canManage && (
        <p className={styles.errorNotice}>
          Esta conta possui permissões protegidas ou que você não pode
          administrar. Solicite a alteração a um responsável autorizado.
        </p>
      )}
      {!access.role_id && (
        <p className={styles.featuresHelp}>
          Esta conta ainda usa permissões individuais anteriores aos papéis. Ao
          escolher um papel, ele substituirá esses acessos. Confira o resumo
          antes de salvar.
        </p>
      )}
      {isSelf && (
        <p className={styles.featuresHelp}>
          Você está alterando sua própria conta. Retirar permissões pode
          encerrar seu acesso ao painel.
        </p>
      )}
      {banned && (
        <p className={styles.featuresHelp}>
          Este usuário está banido. Alterar o papel não desfaz o banimento.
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
      <div className={styles.field}>
        <RelationshipPicker
          resource="roles"
          features={viewerFeatures}
          name="role_id"
          label="Papel *"
          hint="Selecione um papel cujas permissões você pode conceder."
          placeholder="Pesquisar papel…"
          value={roleId}
          options={allRoles
            .filter((role) =>
              role.features.every((code) =>
                canDelegateFeature(viewerFeatures, code),
              ),
            )
            .map((role) => ({
              id: role.id,
              searchTerms: recordSearchTerms(role),
              label: role.name,
            }))}
          onChange={setRoleId}
          onCreated={(record) => {
            if (isRoleRecord(record))
              setCreatedRoles((current) => [...current, record]);
          }}
          disabled={saving || uncertain || !canManage}
        />
        {role?.description && <p>{role.description}</p>}
      </div>
      {role ? (
        <section aria-label="Permissões individuais">
          <h3>Permissões deste usuário</h3>
          <p className={styles.featuresHelp}>
            Desmarque para retirar um acesso apenas desta pessoa. Marque
            novamente para restaurá-lo. Isso não altera o papel dos demais
            usuários.
          </p>
          <FeatureChecklist
            codes={role.features}
            selected={effective}
            viewerFeatures={viewerFeatures}
            disabled={saving || uncertain || !canManage || !canAssign}
            onChange={(selected) =>
              setExclusions([
                ...dormant,
                ...role.features.filter((code) => !selected.includes(code)),
              ])
            }
          />
        </section>
      ) : (
        <details>
          <summary>Consultar permissões atuais</summary>
          <FeatureChecklist codes={previous} />
        </details>
      )}
      {dormant.length > 0 && (
        <details>
          <summary>
            Exclusões preservadas de outros papéis ({dormant.length})
          </summary>
          <p className={styles.featuresHelp}>
            Continuarão bloqueadas se um novo papel passar a concedê-las.
          </p>
          <ul className={styles.dormantExclusions}>
            {dormant.map((code) => (
              <li key={code}>
                <span>
                  {featureCatalog[code as FeatureCode]?.name ?? code}
                  <code>{code}</code>
                </span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={
                    saving ||
                    uncertain ||
                    !canManage ||
                    !canDelegateFeature(viewerFeatures, code)
                  }
                  onClick={() =>
                    setExclusions(
                      exclusions.filter((feature) => feature !== code),
                    )
                  }
                >
                  Remover exclusão
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {role && (
        <section
          className={styles.accessSummary}
          aria-label="Resumo da alteração"
        >
          <h3>Confira antes de salvar</h3>
          <p>
            {effective.length}{" "}
            {effective.length === 1 ? "permissão" : "permissões"} após salvar. A
            adicionar: {added.length} · A retirar: {removed.length}.
          </p>
          {(added.length > 0 || removed.length > 0) && (
            <details>
              <summary>Ver o que muda</summary>
              <ul>
                {added.map((code) => (
                  <li key={`add-${code}`}>
                    Adicionar:{" "}
                    {featureCatalog[code as FeatureCode]?.name ?? code}{" "}
                    <code>{code}</code>
                  </li>
                ))}
                {removed.map((code) => (
                  <li key={`remove-${code}`}>
                    Retirar: {featureCatalog[code as FeatureCode]?.name ?? code}{" "}
                    <code>{code}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p>
            As mudanças valem na próxima requisição, sem precisar entrar
            novamente.
          </p>
        </section>
      )}
      <div className={styles.field}>
        <label htmlFor="access-reason">Justificativa *</label>
        <textarea
          id="access-reason"
          required
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={saving || uncertain || !canManage}
          aria-describedby="access-reason-hint"
        />
        <p id="access-reason-hint">
          Explique a mudança para o histórico de auditoria.
        </p>
      </div>
      <div className={styles.roleActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={saving}
          onClick={uncertain ? onRefresh : onClose}
        >
          Cancelar
        </button>
        {uncertain ? (
          <button
            type="button"
            className={styles.primaryButton}
            onClick={onRefresh}
          >
            Atualizar listagem
          </button>
        ) : (
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={
              saving || !canManage || !canAssign || !changed || !reason.trim()
            }
          >
            {saving ? "Salvando…" : "Salvar acesso"}
          </button>
        )}
      </div>
    </form>
  );
}
