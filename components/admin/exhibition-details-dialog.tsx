import Link from "next/link";
import { useRef } from "react";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import AuditHistoryLink from "./audit-history-link";
import useEntryOptions from "hooks/use-entry-options";
import useLocations from "hooks/use-locations";
import {
  exhibitionTypeLabels,
  exhibitionStatusLabels,
  formatEntryDate,
  type ExhibitionView,
} from "lib/admin/exhibitions";
import styles from "styles/admin.module.css";

export default function ExhibitionDetailsDialog({
  item,
  features,
  onClose,
  onSchedule,
  onCancel,
  onDelete,
}: {
  item: ExhibitionView;
  features: string[];
  onClose: () => void;
  onSchedule: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const options = useEntryOptions(features.includes("read:agents"), false);
  const locations = useLocations(features.includes("read:locations"));
  const editable = ["draft", "scheduled"].includes(item.status);
  const agentName = (id: string | null) =>
    id
      ? (options.agents.find((agent) => agent.id === id)?.label ??
        "Agente vinculado (consulta indisponível)")
      : "Não informado";

  return (
    <AdminDialog
      titleId="exhibition-details-title"
      initialFocus={closeRef}
      busy={false}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>{item.code} · EXPOSIÇÃO</p>
          <h2 id="exhibition-details-title">{item.title}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          aria-label="Fechar exposição"
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.documentDetails}>
        <div className={styles.entryActionBody}>
          <div className={styles.entryDetailsToolbar}>
            <p className={styles.entryStatus}>
              {exhibitionStatusLabels[item.status]}
            </p>
            <AuditHistoryLink
              entity="exhibitions"
              id={item.id}
              allowed={features.includes("read:audit_events")}
            />
          </div>
          {item.status === "draft" && (
            <p>
              {item.starts_on
                ? "Confira o planejamento antes de agendar a exposição."
                : "Informe a data de início na edição para poder agendar a exposição."}
            </p>
          )}
        </div>
        <dl>
          <dt>Tipo</dt>
          <dd>{exhibitionTypeLabels[item.exhibition_type]}</dd>
          <dt>Descrição</dt>
          <dd className={styles.entryText}>
            {item.description || "Não informada"}
          </dd>
          <dt>Início previsto</dt>
          <dd>{formatEntryDate(item.starts_on, true)}</dd>
          <dt>Término previsto</dt>
          <dd>{formatEntryDate(item.ends_on, true)}</dd>
          <dt>Organizador</dt>
          <dd>{agentName(item.organizer_agent_id)}</dd>
          <dt>Curador</dt>
          <dd>{agentName(item.curator_agent_id)}</dd>
          <dt>Localização</dt>
          <dd>
            {item.location_id
              ? (locations.locations.find(
                  (location) => location.id === item.location_id,
                )?.name ?? "Localização vinculada (consulta indisponível)")
              : "Não informada"}
          </dd>
          <dt>Consulta pública</dt>
          <dd>
            {!item.is_public
              ? "Restrita ao acesso interno"
              : ["draft", "cancelled"].includes(item.status)
                ? "Habilitada, mas indisponível na situação atual"
                : "Disponível"}
          </dd>
          <dt>Observações internas</dt>
          <dd className={styles.entryText}>
            {item.internal_notes || "Não informadas"}
          </dd>
          <dt>Cadastrada em</dt>
          <dd>{formatEntryDate(item.created_at)}</dd>
          <dt>Atualizada em</dt>
          <dd>{formatEntryDate(item.updated_at)}</dd>
          {item.cancelled_at && (
            <>
              <dt>Cancelada em</dt>
              <dd>{formatEntryDate(item.cancelled_at)}</dd>
              <dt>Justificativa do cancelamento</dt>
              <dd className={styles.entryText}>{item.cancellation_reason}</dd>
            </>
          )}
        </dl>
      </div>
      <div className={styles.featuresDialogFooter}>
        {item.status === "draft" && features.includes("delete:exhibitions") && (
          <button className={styles.dangerButton} onClick={onDelete}>
            Excluir rascunho
          </button>
        )}
        {editable && features.includes("cancel:exhibitions") && (
          <button className={styles.secondaryButton} onClick={onCancel}>
            Cancelar exposição
          </button>
        )}
        {editable && features.includes("update:exhibitions") && (
          <Link
            className={styles.secondaryButton}
            href={`/admin/exposicoes/${item.id}/editar`}
          >
            Editar
          </Link>
        )}
        {item.status === "draft" &&
          features.includes("schedule:exhibitions") && (
            <button
              className={styles.primaryButton}
              disabled={!item.starts_on}
              onClick={onSchedule}
            >
              Agendar exposição
            </button>
          )}
      </div>
    </AdminDialog>
  );
}
