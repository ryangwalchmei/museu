export type SearchOption = {
  id: string;
  label: string;
  searchTerms?: string[];
};

// Only descriptive/identifying fields returned by the authorized API are indexed.
const fields = [
  "id",
  "name",
  "title",
  "code",
  "record_code",
  "reference_number",
  "entry_number",
  "acquisition_number",
  "loan_number",
  "entry_id",
  "entryId",
  "alternative_names",
  "description",
  "object_name",
  "historical_context",
  "provenance_summary",
  "production_place",
  "production_date_description",
  "inscriptions",
  "biography",
  "date_description",
  "email",
  "phone",
  "address",
  "website_url",
  "reference_uri",
  "original_filename",
  "checksum_sha256",
  "storage_key",
  "internal_notes",
  "notes",
  "purpose",
  "production_start_year",
  "production_end_year",
  "external_url",
  "credit_line",
  "searchTerms",
] as const;

export function recordSearchTerms(record: object): string[] {
  const values = record as Record<string, unknown>;
  return fields.flatMap((field) => {
    const value = values[field];
    if (typeof value === "string") return [value];
    if (typeof value === "number" && Number.isFinite(value))
      return [String(value)];
    if (Array.isArray(value))
      return value.filter(
        (entry): entry is string => typeof entry === "string",
      );
    return [];
  });
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

export function matchesOption(
  option: SearchOption,
  query: string,
  extraTerms: string[] = [],
) {
  const text = normalize(
    [
      option.id,
      option.label,
      ...(option.searchTerms ?? []),
      ...extraTerms,
    ].join(" "),
  );
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((term) => text.includes(term));
}
