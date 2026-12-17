import useItemIdentifierSearch from "hooks/use-item-identifier-search";
import { matchesOption, type SearchOption } from "lib/admin/option-search";
import { useEffect, useId, useRef, useState } from "react";
import styles from "styles/admin.module.css";

export default function EntryItemPicker({
  searchItemIdentifiers = false,
  name,
  label,
  hint,
  value,
  options,
  disabled,
  onChange,
  onCreate,
  createLabel = "Cadastrar novo item",
  placeholder = "Pesquisar por ID, código ou palavras-chave…",
  emptyMessage = "Nenhum item disponível para esta pesquisa.",
}: {
  searchItemIdentifiers?: boolean;
  name: string;
  label: string;
  hint: string;
  value: string;
  options: SearchOption[];
  disabled: boolean;
  onChange: (value: string) => void;
  onCreate?: (title: string) => void;
  createLabel?: string;
  placeholder?: string;
  emptyMessage?: string;
}) {
  const [search, setSearch] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const identifiers = useItemIdentifierSearch(
    searchItemIdentifiers && open && !disabled,
  );
  const matches = options.filter((option) =>
    matchesOption(option, search ?? "", identifiers.terms.get(option.id)),
  );
  const selected = options.find((option) => option.id === value);
  const selectedLabel =
    selected?.label ?? (value ? "Vínculo atual (consulta indisponível)" : "");
  const unavailable = disabled;
  const optionCount = matches.length + (onCreate ? 1 : 0);
  const expanded = open && !unavailable;
  const instanceId = useId();
  const id = `entry-${name}-${instanceId}`;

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

  function select(optionId: string) {
    onChange(optionId);
    close();
  }

  function create() {
    const title = search?.trim() ?? "";
    close();
    onCreate?.(title);
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={value} disabled={disabled} />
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
            placeholder={placeholder}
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
                else if (onCreate && active === matches.length) create();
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
            {identifiers.error && <p role="status">{identifiers.error}</p>}
            {matches.length === 0 && <p role="status">{emptyMessage}</p>}
            <ul
              ref={listRef}
              id={`${id}-options`}
              role="listbox"
              aria-label={label}
            >
              {matches.map((option, index) => (
                <li
                  key={option.id}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={option.id === value}
                  className={
                    index === active
                      ? styles.agentAutocompleteActive
                      : undefined
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(index)}
                  onClick={() => select(option.id)}
                >
                  {option.label}
                </li>
              ))}
              {onCreate && (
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
                  +{" "}
                  {search?.trim() && matches.length === 0
                    ? `Cadastrar “${search.trim()}”`
                    : createLabel}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      <p id={`${id}-hint`}>{hint}</p>
    </div>
  );
}
