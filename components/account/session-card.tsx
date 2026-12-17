import { useRef, useState, type FormEvent } from "react";
import AdminIcon from "components/admin/icons";
import type { AccountSession } from "lib/account";
import { deviceTitle, deviceType } from "lib/session-device";
import styles from "styles/account.module.css";

export function sessionDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Fortaleza",
  }).format(new Date(value));
}
function activity(value: string | null, now: number) {
  if (!value) return "Ainda não registrada";
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return "Há menos de um minuto";
  const relative = new Intl.RelativeTimeFormat("pt-BR", { numeric: "always" });
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  return relative.format(-Math.floor(minutes / 1440), "day");
}
function location(item: AccountSession) {
  const value = item.device?.location;
  if (!value) return "Não disponível neste acesso";
  const country = value.country
    ? new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(value.country)
    : null;
  return [value.city, value.region, country].filter(Boolean).join(", ");
}

export default function SessionCard({
  item,
  now,
  disabled,
  preventSignOut,
  onRevoke,
  onRename,
}: {
  item: AccountSession;
  now: number;
  disabled: boolean;
  preventSignOut: boolean;
  onRevoke: (button: HTMLButtonElement) => void;
  onRename: (name: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const device = item.device;
  const details = [
    [
      "Navegador",
      [device?.browser, device?.browser_version].filter(Boolean).join(" ") ||
        "Não identificado",
    ],
    [
      "Sistema operacional",
      [device?.os, device?.os_version].filter(Boolean).join(" ") ||
        "Não identificado",
    ],
    ["Tipo de dispositivo", deviceType(device?.type)],
    ["Modelo do aparelho", device?.model || "Não informado pelo navegador"],
    ["IP público no login", device?.ip || "Não disponível neste acesso"],
    ["Localização aproximada no login", location(item)],
    ["Início da sessão", sessionDate(item.created_at)],
    [
      "Última atividade registrada",
      item.last_seen_at
        ? sessionDate(item.last_seen_at)
        : "Ainda não registrada",
    ],
    ["Expira em", sessionDate(item.expires_at)],
    [
      "Sessão atual",
      item.is_current
        ? "Sim, você está usando esta sessão"
        : "Não, este é outro acesso",
    ],
    ["Nome personalizado", item.display_name || "Não definido"],
  ];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || saving) return;
    setSaving(true);
    try {
      if (await onRename(name)) {
        setEditing(false);
        requestAnimationFrame(() => editButton.current?.focus());
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <li>
      <div className={styles.sessionTitle}>
        <AdminIcon
          name={
            device?.type === "mobile"
              ? "phone"
              : device?.type === "tablet"
                ? "tablet"
                : "devices"
          }
        />
        <h3>{deviceTitle(device)}</h3>
        {item.is_current && (
          <span className={styles.currentSession}>Sessão atual</span>
        )}
      </div>
      <p className={styles.sessionSubtitle}>
        {[item.display_name, deviceType(device?.type)]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <dl className={styles.sessionDates}>
        <div>
          <dt>Início</dt>
          <dd>
            <time dateTime={item.created_at}>
              {sessionDate(item.created_at)}
            </time>
          </dd>
        </div>
        <div>
          <dt>Última atividade</dt>
          <dd>
            {item.last_seen_at ? (
              <time
                dateTime={item.last_seen_at}
                title={sessionDate(item.last_seen_at)}
              >
                {activity(item.last_seen_at, now)}
              </time>
            ) : (
              activity(null, now)
            )}
          </dd>
        </div>
      </dl>
      <details className={styles.sessionDetails}>
        <summary>
          <span className={styles.showDetails}>Ver detalhes</span>
          <span className={styles.hideDetails}>Ocultar detalhes</span>
          <AdminIcon name="chevron" />
        </summary>
        {!device && (
          <p className={styles.sessionDetailHint}>
            Este acesso começou antes do registro de informações do dispositivo.
            Os dados estarão disponíveis em um novo login.
          </p>
        )}
        <dl className={styles.sessionDetailGrid}>
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.sessionDetailHint}>
          A identificação depende das informações fornecidas pelo navegador. A
          localização é estimada pelo IP e pode variar com VPN ou rede móvel. Os
          horários seguem o fuso de Brasília.
        </p>
        {editing ? (
          <form onSubmit={save} className={styles.sessionNameForm}>
            <label htmlFor={`session-name-${item.id}`}>Nome deste acesso</label>
            <input
              id={`session-name-${item.id}`}
              ref={input}
              maxLength={80}
              value={name}
              disabled={disabled || saving}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Notebook do Ryan"
              aria-describedby={`session-name-hint-${item.id}`}
            />
            <small id={`session-name-hint-${item.id}`}>
              Até 80 caracteres. Deixe vazio para remover o nome.
            </small>
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondary}
                disabled={disabled || saving}
                onClick={() => {
                  setEditing(false);
                  requestAnimationFrame(() => editButton.current?.focus());
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={styles.primary}
                disabled={disabled || saving}
              >
                {saving ? "Salvando…" : "Salvar nome"}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            ref={editButton}
            className={styles.secondary}
            disabled={disabled}
            onClick={() => {
              setName(item.display_name ?? "");
              setEditing(true);
              requestAnimationFrame(() => input.current?.focus());
            }}
          >
            <AdminIcon name="edit" />
            {item.display_name ? "Editar nome" : "Nomear acesso"}
          </button>
        )}
      </details>
      <button
        type="button"
        className={styles.secondary}
        disabled={disabled || preventSignOut}
        aria-label={
          item.is_current
            ? "Sair desta sessão"
            : `Encerrar sessão iniciada em ${sessionDate(item.created_at)}`
        }
        onClick={(event) => onRevoke(event.currentTarget)}
      >
        <AdminIcon name="logout" />
        {item.is_current ? "Sair desta sessão" : "Encerrar sessão"}
      </button>
    </li>
  );
}
