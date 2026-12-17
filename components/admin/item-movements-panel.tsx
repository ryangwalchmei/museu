import { useRef, useState } from "react";
import { useRouter } from "next/router";
import useItemMovements from "hooks/use-item-movements";
import useLocations from "hooks/use-locations";
import useEntryOptions from "hooks/use-entry-options";
import {
  type MovementAction,
  type ItemMovementView,
} from "lib/admin/item-movements";
import { formatEntryDate } from "lib/admin/entry-records";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { documentResponseError, isDocumentRecord } from "lib/admin/documents";
import type { DocumentRecord } from "lib/admin/types";
import DocumentDetailsDialog from "./document-details-dialog";
import AuditHistoryLink from "./audit-history-link";
import ItemMovementForm from "./item-movement-form";
import styles from "styles/admin.module.css";

export default function ItemMovementsPanel({
  itemId,
  active,
  features,
  busy,
  onBusyChange,
}: {
  itemId: string;
  active: boolean;
  features: string[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const canRead = features.includes("read:item_movements");
  const canReadLocations = features.includes("read:locations");
  const data = useItemMovements(itemId, canRead);
  const places = useLocations(canRead && canReadLocations);
  const options = useEntryOptions(
    canRead && features.includes("read:agents"),
    canRead && features.includes("read:documents"),
  );
  const [editor, setEditor] = useState<{
    action: MovementAction;
    movement?: ItemMovementView;
  } | null>(null);
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [documentError, setDocumentError] = useState("");
  const openLock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const ordered = [...data.items].sort(
    (a, b) =>
      b.sequence_number - a.sequence_number ||
      b.created_at.localeCompare(a.created_at),
  );
  const current = ordered.find((movement) => !movement.voided_at);
  const invalidCount = data.items.filter(
    (movement) => movement.voided_at,
  ).length;
  const locationName = (id: string | null) =>
    id
      ? (places.locations.find((place) => place.id === id)?.name ??
        "Local vinculado (consulta indisponível)")
      : "Sem localização anterior registrada";
  const canChoose = canReadLocations && !places.loading && !places.error;

  function back(saved = false) {
    setEditor(null);
    if (saved)
      setNotice(
        "Movimentação salva. A localização e o histórico foram atualizados.",
      );
    data.reload();
    if (canReadLocations) places.reload();
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function openDocument(id: string) {
    if (openLock.current) return;
    openLock.current = true;
    onBusyChange(true);
    setDocumentError("");
    try {
      const signal = AbortSignal.timeout(15000);
      await verifyAdminSession(signal, "read:documents");
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(id)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok)
        throw await documentResponseError(
          response,
          "Não foi possível abrir o documento.",
        );
      const body: unknown = await response.json();
      if (!isDocumentRecord(body)) throw new Error();
      setDocument(body);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401)
        void router.replace("/auth/login");
      else
        setDocumentError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível abrir o documento. Tente novamente.",
        );
    } finally {
      openLock.current = false;
      onBusyChange(false);
    }
  }

  return (
    <section
      className={styles.entryItemsPanel}
      aria-labelledby="item-movements-title"
    >
      <div className={styles.entryDetailsToolbar}>
        <h3 id="item-movements-title" ref={heading} tabIndex={-1}>
          Localização e movimentações
        </h3>
        {canRead && !editor && (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || data.loading}
            onClick={() => {
              data.reload();
              if (canReadLocations) places.reload();
            }}
          >
            Atualizar histórico
          </button>
        )}
      </div>
      {!canRead ? (
        <p>
          Você não tem permissão para consultar as movimentações deste item.
        </p>
      ) : data.loading ? (
        <p role="status">Carregando movimentações…</p>
      ) : data.error ? (
        <div role="alert">
          <p>{data.error}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={data.reload}
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <div className={styles.entryReceipt}>
            <h4>Localização atual</h4>
            <p>
              <strong>
                {current
                  ? locationName(current.to_location_id)
                  : "Ainda não registrada"}
              </strong>
            </p>
            {current && <p>Desde {formatEntryDate(current.moved_at)}</p>}
          </div>
          {places.error && <p role="alert">{places.error}</p>}
          {options.error && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={options.reload}
            >
              Tentar carregar opções novamente
            </button>
          )}
          {options.error && <p role="alert">{options.error}</p>}
          {notice && (
            <p className={styles.successNotice} role="status">
              {notice}
            </p>
          )}
          {documentError && (
            <p className={styles.fieldError} role="alert">
              {documentError}
            </p>
          )}
          {editor ? (
            <ItemMovementForm
              key={`${editor.action}:${editor.movement?.id ?? "new"}`}
              itemId={itemId}
              action={editor.action}
              movement={editor.movement}
              current={current}
              locations={places.locations}
              canReadLocations={canChoose}
              agents={options.agents}
              documents={options.documents}
              agentsReady={options.agentsReady}
              documentsReady={options.documentsReady}
              onBusyChange={onBusyChange}
              onCancel={() => back()}
              onSaved={() => back(true)}
            />
          ) : (
            <>
              {active && features.includes("create:item_movements") && (
                <div>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={
                      busy ||
                      (!canChoose && !features.includes("create:locations"))
                    }
                    onClick={() => {
                      setNotice("");
                      setEditor({ action: "create" });
                    }}
                  >
                    {current
                      ? "Registrar movimentação"
                      : "Registrar localização inicial"}
                  </button>
                  {!canReadLocations &&
                    !features.includes("create:locations") && (
                      <p>
                        Você precisa de permissão para consultar os locais e
                        escolher o destino.
                      </p>
                    )}
                </div>
              )}
              {!active && (
                <p>
                  Este item está inativo. O histórico permanece disponível;
                  novos movimentos exigem um item ativo.
                </p>
              )}
              {invalidCount > 0 && (
                <label className={styles.entryHistoryToggle}>
                  <input
                    type="checkbox"
                    checked={history}
                    onChange={(event) => setHistory(event.target.checked)}
                  />{" "}
                  Mostrar registros invalidados e retificados ({invalidCount})
                </label>
              )}
              <h4>Histórico de movimentações</h4>
              {!data.items.length && (
                <p>
                  Nenhuma movimentação registrada. Registre a localização
                  inicial para começar o acompanhamento.
                </p>
              )}
              <ol className={styles.entryItemList}>
                {ordered
                  .filter((movement) => history || !movement.voided_at)
                  .map((movement) => (
                    <li key={movement.id} className={styles.entryItemCard}>
                      <div className={styles.entryDetailsToolbar}>
                        <h4>Movimento #{movement.sequence_number}</h4>
                        <span className={styles.entryStatus}>
                          {movement.voided_at
                            ? data.items.some(
                                (row) => row.supersedes_id === movement.id,
                              )
                              ? "Retificado"
                              : "Invalidado"
                            : movement.id === current?.id
                              ? "Localização atual"
                              : "Registrado"}
                        </span>
                      </div>
                      <p>
                        {locationName(movement.from_location_id)} →{" "}
                        {locationName(movement.to_location_id)}
                      </p>
                      <p>{formatEntryDate(movement.moved_at)}</p>
                      <p className={styles.entryText}>{movement.reason}</p>
                      <details>
                        <summary>Detalhes do movimento</summary>
                        <dl className={styles.itemDetails}>
                          <div>
                            <dt>Responsável pela autorização</dt>
                            <dd>{movement.authorized_by}</dd>
                          </div>
                          <div>
                            <dt>Quem realizou</dt>
                            <dd>
                              {movement.performed_by_agent_id
                                ? (options.agents.find(
                                    (agent) =>
                                      agent.id ===
                                      movement.performed_by_agent_id,
                                  )?.label ??
                                  "Agente vinculado (consulta indisponível)")
                                : "Não informado"}
                            </dd>
                          </div>
                          <div>
                            <dt>Observações</dt>
                            <dd className={styles.entryText}>
                              {movement.notes || "Não informadas"}
                            </dd>
                          </div>
                          {movement.voided_at && (
                            <>
                              <div>
                                <dt>Invalidado em</dt>
                                <dd>{formatEntryDate(movement.voided_at)}</dd>
                              </div>
                              <div>
                                <dt>Justificativa</dt>
                                <dd className={styles.entryText}>
                                  {movement.void_reason}
                                </dd>
                              </div>
                            </>
                          )}
                          {movement.supersedes_id && (
                            <div>
                              <dt>Retificação</dt>
                              <dd>
                                Substitui um registro anterior na mesma posição
                                do histórico.
                              </dd>
                            </div>
                          )}
                        </dl>
                        {movement.document_id &&
                          (features.includes("read:documents") ? (
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              disabled={busy}
                              onClick={() =>
                                void openDocument(movement.document_id!)
                              }
                            >
                              Visualizar comprovante
                            </button>
                          ) : (
                            <p>
                              Documento vinculado. Sua conta não tem permissão
                              para consultá-lo.
                            </p>
                          ))}
                        <AuditHistoryLink
                          entity="item_movements"
                          id={movement.id}
                          allowed={features.includes("read:audit_events")}
                        />
                      </details>
                      {!movement.voided_at && (
                        <div className={styles.entryItemActions}>
                          {features.includes("supersede:item_movements") && (
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              disabled={busy}
                              onClick={() => {
                                setNotice("");
                                setEditor({ action: "supersede", movement });
                              }}
                            >
                              Retificar
                            </button>
                          )}
                          {movement.id === current?.id &&
                            features.includes("void:item_movements") && (
                              <button
                                type="button"
                                className={styles.deleteLink}
                                disabled={busy}
                                onClick={() => {
                                  setNotice("");
                                  setEditor({ action: "void", movement });
                                }}
                              >
                                Invalidar último movimento
                              </button>
                            )}
                        </div>
                      )}
                    </li>
                  ))}
              </ol>
            </>
          )}
        </>
      )}
      {document && (
        <DocumentDetailsDialog
          item={document}
          features={features}
          onClose={() => setDocument(null)}
        />
      )}
    </section>
  );
}
