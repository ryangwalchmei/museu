import { recordSearchTerms } from "lib/admin/option-search";
import { verifyEmbeddedAdminAction } from "lib/admin/client";
import RelationshipPicker from "./relationship-picker";
import { HierarchyExclusionsContext, useAdminFeatures } from "./admin-features";
import { useContext, useId } from "react";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import {
  AdminRequestError,
  isLocationRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { LocationRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import useLocations from "hooks/use-locations";
import {
  getLocationParentOptions,
  locationTypeLabels,
} from "lib/admin/locations";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "location-identity",
    title: "Identificação do espaço",
    description: "Identifique o local com código, nome e tipo de espaço.",
  },
  {
    id: "location-hierarchy",
    title: "Hierarquia e endereço",
    description:
      "Posicione o local na estrutura física e registre o endereço quando necessário.",
  },
  {
    id: "location-access",
    title: "Acesso e disponibilidade",
    description:
      "Oriente a equipe sobre o acesso e a disponibilidade deste local.",
  },
];

export default function LocationForm({
  enhanced = false,
  location,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  location?: LocationRecord;
  initialName?: string;
  onSaved?: (record: LocationRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const formId = useId();
  const features = useAdminFeatures();
  const exclusions = useContext(HierarchyExclusionsContext);
  const editing = !!location;
  const [locationType, setLocationType] = useState<
    LocationRecord["location_type"]
  >(location?.location_type ?? "room");
  const [address, setAddress] = useState(location?.address ?? "");
  const [accessNotes, setAccessNotes] = useState(location?.access_notes ?? "");
  const {
    locations,
    loading,
    error: parentsError,
    reload,
  } = useLocations(features.includes("read:locations"));
  const parentOptions = getLocationParentOptions(
    locations,
    location?.id,
  ).filter((option) => !exclusions.locations?.includes(option.id));
  const [code, setCode] = useState(location?.code ?? "");
  const [parentId, setParentId] = useState(location?.parent_id ?? "");
  const codeRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [name, setName] = useState(location?.name ?? initialName);
  const [description, setDescription] = useState(location?.description ?? "");
  const [active, setActive] = useState(location?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [errors, setErrors] = useState({ code: "", name: "", description: "" });
  const lock = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const cleanName = name.trim(),
      cleanDescription = description.trim();
    const validation = {
      code: /^[A-Z0-9-]{1,30}$/.test(code.trim().toUpperCase())
        ? ""
        : "Informe um código com até 30 letras, números ou hífens.",
      name: !cleanName
        ? "Informe o nome da localização."
        : cleanName.length > 150
          ? "Use até 150 caracteres."
          : "",
      description:
        cleanDescription.length > 1000 ? "Use até 1.000 caracteres." : "",
    };
    setErrors(validation);
    setError("");
    if (validation.code || validation.name || validation.description) {
      (validation.code
        ? codeRef
        : validation.name
          ? nameRef
          : descriptionRef
      ).current?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      await (onSaved ? verifyEmbeddedAdminAction : verifyAdminSession)(
        AbortSignal.timeout(15000),
        editing ? "update:locations" : "create:locations",
      );
      sent = true;
      const response = await fetch(
        location
          ? `/api/v1/locations/${encodeURIComponent(location.id)}`
          : "/api/v1/locations",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location_type: locationType,
            address: address.trim() || null,
            access_notes: accessNotes.trim() || null,
            code: code.trim().toUpperCase(),
            ...(editing && parentId === (location?.parent_id ?? "")
              ? {}
              : { parent_id: parentId || null }),
            name: cleanName,
            description: cleanDescription || null,
            is_active: active,
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (response.status === 403)
        throw new AdminRequestError(
          editing
            ? "Você não tem permissão para atualizar localizações."
            : "Você não tem permissão para cadastrar localizações.",
          403,
        );
      if (response.status === 404)
        throw new AdminRequestError(
          "Esta localização não está mais disponível. Volte à listagem para consultar as localizações existentes.",
          404,
        );
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível salvar. Revise os dados e tente novamente.",
          response.status,
        );
      }
      const item: unknown = await response.json();
      if (!isLocationRecord(item)) throw new Error();
      if (onSaved) onSaved(item);
      else
        await router.push(
          `/admin/localizacoes?${editing ? "atualizada" : "criada"}=${encodeURIComponent(item.id)}`,
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          editing
            ? "Não foi possível confirmar a atualização. Consulte a localização na listagem para verificar se as alterações foram salvas."
            : "Não foi possível confirmar o cadastro. Consulte a listagem antes de tentar novamente para evitar uma localização duplicada.",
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
      onBusyChange?.(false);
    }
  }

  return (
    <HierarchyExclusionsContext
      value={{
        ...exclusions,
        locations: [
          ...(exclusions.locations ?? []),
          ...locations
            .filter(
              (option) =>
                !parentOptions.some((parent) => parent.id === option.id),
            )
            .map((option) => option.id),
          ...(location ? [location.id] : []),
        ],
      }}
    >
      <form
        className={`${styles.panel} ${enhanced ? ui.form : ""}`}
        onSubmit={submit}
        noValidate
        aria-busy={saving}
      >
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <div>
            <h2>Informações da localização</h2>
            <p>
              Identifique o espaço físico e sua posição na estrutura do museu.
            </p>
          </div>
          <span className={styles.formStep}>
            {editing ? "EDIÇÃO" : "01 / CADASTRO"}
          </span>
        </div>
        <div className={enhanced ? ui.formBody : styles.formBody}>
          <p className={styles.requiredHint}>
            Os campos marcados com * são obrigatórios.
          </p>
          {error && (
            <div
              ref={errorRef}
              className={styles.errorNotice}
              role="alert"
              tabIndex={-1}
            >
              <AdminIcon name="info" />
              <div>
                {error}
                {uncertain && (
                  <Link href="/admin/localizacoes">
                    Consultar localizações
                    <AdminIcon name="arrow" />
                  </Link>
                )}
              </div>
            </div>
          )}
          <AdminFormSection
            enhanced={enhanced}
            section={editorSections[0]}
            number={1}
          >
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-code`}>
                Código <span>*</span>
              </label>
              <input
                ref={codeRef}
                id={`${formId}-location-code`}
                name="code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setErrors((current) => ({ ...current, code: "" }));
                }}
                maxLength={30}
                required
                placeholder="Ex.: RT-SALA-01"
                disabled={saving || uncertain}
                aria-invalid={!!errors.code}
                aria-describedby={`${formId}-code-hint`}
              />
              <p
                id={`${formId}-code-hint`}
                className={errors.code ? styles.fieldError : undefined}
              >
                {errors.code ||
                  "Código único. Use letras, números e hífens; as letras serão salvas em maiúsculas."}
              </p>
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-name`}>
                Nome da localização <span>*</span>
              </label>
              <input
                ref={nameRef}
                id={`${formId}-location-name`}
                name="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((current) => ({ ...current, name: "" }));
                }}
                maxLength={150}
                placeholder="Ex.: Sala de reserva técnica"
                required
                disabled={saving || uncertain}
                aria-invalid={!!errors.name}
                aria-describedby={
                  errors.name ? `${formId}-name-error` : `${formId}-name-hint`
                }
              />
              {errors.name ? (
                <p id={`${formId}-name-error`} className={styles.fieldError}>
                  {errors.name}
                </p>
              ) : (
                <p id={`${formId}-name-hint`}>
                  Use um nome que a equipe reconheça no espaço físico.
                </p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-type`}>
                Tipo de localização <span>*</span>
              </label>
              <select
                id={`${formId}-location-type`}
                value={locationType}
                required
                disabled={saving || uncertain}
                onChange={(event) =>
                  setLocationType(
                    event.target.value as LocationRecord["location_type"],
                  )
                }
              >
                {Object.entries(locationTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-description`}>
                Descrição
              </label>
              <textarea
                ref={descriptionRef}
                id={`${formId}-location-description`}
                name="description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setErrors((current) => ({ ...current, description: "" }));
                }}
                maxLength={1000}
                rows={6}
                placeholder="Descreva o espaço e sua finalidade…"
                disabled={saving || uncertain}
                aria-invalid={!!errors.description}
                aria-describedby={
                  errors.description
                    ? `${formId}-description-error ${formId}-description-count`
                    : `${formId}-description-hint ${formId}-description-count`
                }
              />
              <div className={styles.fieldMeta}>
                {errors.description ? (
                  <p
                    id={`${formId}-description-error`}
                    className={styles.fieldError}
                  >
                    {errors.description}
                  </p>
                ) : (
                  <p id={`${formId}-description-hint`}>
                    Opcional. Registre a finalidade e as características do
                    local.
                  </p>
                )}
                <span id={`${formId}-description-count`}>
                  {description.length}/1.000
                </span>
              </div>
            </div>
          </AdminFormSection>
          <AdminFormSection
            enhanced={enhanced}
            section={editorSections[1]}
            number={2}
          >
            <div className={styles.field}>
              <RelationshipPicker
                resource="locations"
                name="parent_id"
                label="Localização superior"
                value={parentId}
                onChange={setParentId}
                options={parentOptions.map((option) => ({
                  id: option.id,
                  searchTerms: recordSearchTerms(option),
                  label: `${option.code} · ${option.name}`,
                }))}
                disabled={saving || uncertain}
                ready={
                  features.includes("read:locations") &&
                  !loading &&
                  !parentsError
                }
                placeholder="Pesquisar superior…"
                hint="Opcional. Pesquise um registro ativo ou cadastre um novo."
              />
              <p id={`${formId}-parent-hint`}>
                {loading
                  ? "Carregando localizações…"
                  : "Selecione o local que contém este espaço, como o prédio de uma sala. A própria localização e seus descendentes não podem ser selecionados."}
              </p>
              {parentsError && (
                <div role="alert">
                  <p>{parentsError}</p>
                  <button
                    type="button"
                    className={styles.textLink}
                    onClick={reload}
                  >
                    Tentar novamente
                  </button>
                </div>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-address`}>Endereço</label>
              <textarea
                id={`${formId}-location-address`}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={500}
                rows={3}
                disabled={saving || uncertain}
                aria-describedby={`${formId}-address-hint`}
                placeholder="Rua, número, bairro e cidade, quando necessário."
              />
              <p id={`${formId}-address-hint`}>Opcional. Até 500 caracteres.</p>
            </div>
          </AdminFormSection>
          <AdminFormSection
            enhanced={enhanced}
            section={editorSections[2]}
            number={3}
          >
            <div className={styles.field}>
              <label htmlFor={`${formId}-location-access-notes`}>
                Observações de acesso
              </label>
              <textarea
                id={`${formId}-location-access-notes`}
                value={accessNotes}
                onChange={(event) => setAccessNotes(event.target.value)}
                maxLength={2000}
                rows={4}
                disabled={saving || uncertain}
                aria-describedby={`${formId}-access-hint`}
                placeholder="Orientações de acesso, horários ou procedimentos da equipe."
              />
              <p id={`${formId}-access-hint`}>
                Opcional. Até 2.000 caracteres. Não registre senhas ou códigos
                de segurança.
              </p>
            </div>
            <div className={styles.statusField}>
              <div>
                <label htmlFor={`${formId}-location-active`}>
                  Localização ativa
                </label>
                <p>
                  Indique se a localização está disponível para uso na
                  organização do acervo.
                </p>
              </div>
              <input
                className={styles.switch}
                type="checkbox"
                role="switch"
                id={`${formId}-location-active`}
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
                disabled={saving || uncertain}
              />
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
              Cancelar
            </button>
          ) : (
            <Link href="/admin/localizacoes" className={styles.secondaryButton}>
              Cancelar
            </Link>
          )}
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={saving || uncertain}
          >
            {saving ? (
              <>
                <span className={styles.spinner} />
                {editing ? "Salvando…" : "Cadastrando…"}
              </>
            ) : (
              <>
                <AdminIcon name={editing ? "check" : "plus"} />
                {editing ? "Salvar alterações" : "Cadastrar localização"}
              </>
            )}
          </button>
        </div>
      </form>
    </HierarchyExclusionsContext>
  );
}
