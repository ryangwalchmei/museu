import { useEffect, useRef, useState } from "react";
import styles from "styles/admin.module.css";

export default function AgentPicker({
  name,
  label,
  hint,
  value,
  agents,
  disabled,
  canRead,
  ready,
  canCreate,
  hasCreatedSelection,
  onChange,
  onCreate,
}: {
  name: string;
  label: string;
  hint: string;
  value: string;
  agents: { id: string; label: string }[];
  disabled: boolean;
  canRead: boolean;
  ready: boolean;
  canCreate: boolean;
  hasCreatedSelection: boolean;
  onChange: (value: string) => void;
  onCreate: (name: string) => void;
}) {
  const [search, setSearch] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR");
  const matches = agents.filter((agent) =>
    normalize(agent.label).includes(normalize(search?.trim() ?? "")),
  );
  const selected = agents.find((agent) => agent.id === value);
  const selectedLabel =
    selected?.label ?? (value ? "Vínculo atual (consulta indisponível)" : "");
  const unavailable =
    disabled || (!ready && !hasCreatedSelection && !canCreate);
  const optionCount = matches.length + (canCreate ? 1 : 0);
  const expanded = open && !unavailable;
  const id = `entry-${name}`;

  useEffect(() => {
    if (open && active >= 0) {
      listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
    }
  }, [active, open]);

  function close() {
    setOpen(false);
    setSearch(null);
    setActive(-1);
  }

  function select(agentId: string) {
    onChange(agentId);
    close();
  }

  function create() {
    const name = search?.trim() ?? "";
    close();
    onCreate(name);
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        type="hidden"
        name={name}
        value={value}
        disabled={disabled || (!ready && !hasCreatedSelection)}
      />
      <div
        className={styles.agentAutocomplete}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            close();
        }}
      >
        <div className={styles.agentAutocompleteControl}>
          <input
            ref={inputRef}
            id={id}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? `${id}-options` : undefined}
            aria-activedescendant={
              expanded && active >= 0 && active < optionCount
                ? `${id}-option-${active}`
                : undefined
            }
            aria-describedby={`${id}-hint`}
            autoComplete="off"
            placeholder={
              canRead && !ready ? "Carregando agentes…" : "Pesquisar pelo nome…"
            }
            value={search ?? selectedLabel}
            disabled={unavailable}
            onFocus={() => {
              setOpen(true);
              setActive(-1);
            }}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setSearch(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setOpen(true);
                if (optionCount) {
                  const step = event.key === "ArrowDown" ? 1 : -1;
                  setActive((current) =>
                    current < 0
                      ? step === 1
                        ? 0
                        : optionCount - 1
                      : (current + step + optionCount) % optionCount,
                  );
                }
              } else if (event.key === "Enter" && expanded) {
                event.preventDefault();
                if (matches[active]) select(matches[active].id);
                else if (canCreate && active === matches.length) create();
              } else if (event.key === "Escape" && expanded) {
                event.preventDefault();
                event.stopPropagation();
                close();
              }
            }}
          />
          {value && (
            <button
              type="button"
              aria-label={`Limpar — ${label}`}
              disabled={unavailable}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                select("");
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
          <button
            type="button"
            aria-label={`Mostrar sugestões — ${label}`}
            disabled={unavailable}
            aria-expanded={expanded}
            aria-controls={expanded ? `${id}-options` : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (expanded) close();
              else {
                inputRef.current?.focus();
                setOpen(true);
              }
            }}
          >
            ▾
          </button>
        </div>
        {expanded && (
          <div className={styles.agentAutocompletePopup}>
            {matches.length === 0 && (
              <p role="status">
                {ready
                  ? "Nenhum agente encontrado."
                  : "Consulta de agentes indisponível."}
              </p>
            )}
            <ul
              ref={listRef}
              id={`${id}-options`}
              role="listbox"
              aria-label={label}
            >
              {matches.map((agent, index) => (
                <li
                  key={agent.id}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={agent.id === value}
                  className={
                    index === active
                      ? styles.agentAutocompleteActive
                      : undefined
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(index)}
                  onClick={() => select(agent.id)}
                >
                  {agent.label}
                </li>
              ))}
              {canCreate && (
                <li
                  id={`${id}-option-${matches.length}`}
                  role="option"
                  aria-selected={false}
                  className={
                    active === matches.length
                      ? styles.agentAutocompleteActive
                      : undefined
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(matches.length)}
                  onClick={create}
                >
                  {matches.length === 0 && search?.trim()
                    ? `+ Cadastrar “${search.trim()}”`
                    : "+ Cadastrar novo agente"}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      <p id={`${id}-hint`}>
        {canRead
          ? hint
          : "Sem permissão para pesquisar agentes. O vínculo atual será preservado, a menos que você cadastre um novo agente."}
      </p>
    </div>
  );
}
