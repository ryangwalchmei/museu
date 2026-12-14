import { useId, useState } from "react";
import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";
import { canDelegateFeature } from "lib/admin/roles";
import styles from "styles/admin.module.css";

export default function FeatureChecklist({
  codes,
  selected = codes,
  viewerFeatures,
  onChange,
  disabled = false,
}: {
  codes: string[];
  selected?: string[];
  viewerFeatures?: string[];
  onChange?: (features: string[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const groups: Record<string, string[]> = {};
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  for (const code of codes) {
    const definition = featureCatalog[code as FeatureCode];
    if (
      !`${code} ${definition?.name ?? ""} ${definition?.description ?? ""} ${definition?.module ?? ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(normalizedQuery)
    )
      continue;
    const moduleName = definition?.module ?? "Outras permissões";
    (groups[moduleName] ??= []).push(code);
  }

  return (
    <div className={styles.permissionList}>
      <div className={styles.field}>
        <label htmlFor={`${id}-search`}>Buscar permissão</label>
        <input
          id={`${id}-search`}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome, módulo ou código…"
        />
      </div>
      <p className={styles.featuresHelp} aria-live="polite">
        {onChange
          ? `Selecionadas: ${selected.filter((code) => codes.includes(code)).length} de ${codes.length}`
          : `${codes.length} ${codes.length === 1 ? "permissão neste papel" : "permissões neste papel"}`}
      </p>
      {Object.entries(groups).map(([moduleName, features]) => (
        <fieldset key={moduleName} className={styles.permissionGroup}>
          <legend>{moduleName}</legend>
          {features.map((code) => {
            const definition = featureCatalog[code as FeatureCode];
            const locked =
              !!viewerFeatures && !canDelegateFeature(viewerFeatures, code);
            return (
              <label key={code} className={styles.permissionOption}>
                {onChange && (
                  <input
                    type="checkbox"
                    checked={selected.includes(code)}
                    disabled={disabled || locked}
                    onChange={(event) =>
                      onChange(
                        event.target.checked
                          ? [...selected, code]
                          : selected.filter((feature) => feature !== code),
                      )
                    }
                  />
                )}
                <span>
                  <strong>{definition?.name ?? code}</strong>
                  <code>{code}</code>
                  <span>
                    {definition?.description ??
                      "Permissão cadastrada no sistema."}
                  </span>
                  {definition?.kind === "technical" && (
                    <small>
                      Permissão técnica · exclusiva de desenvolvedores
                    </small>
                  )}
                  {onChange && locked && (
                    <small>
                      Você não pode conceder ou alterar esta permissão.
                    </small>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
      {!Object.keys(groups).length && (
        <p role="status">
          {codes.length
            ? "Nenhuma permissão encontrada para essa busca."
            : "Este papel não concede permissões."}
        </p>
      )}
    </div>
  );
}
