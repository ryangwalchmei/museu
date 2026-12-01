interface HierarchicalRecord {
  id: string;
  parent_id: string | null;
  name: string;
  is_active: boolean;
}

export function getParentOptions<T extends HierarchicalRecord>(
  items: T[],
  editingId?: string,
) {
  const children = new Map<string, string[]>();
  for (const item of items) {
    if (!item.parent_id) continue;
    const siblings = children.get(item.parent_id) ?? [];
    siblings.push(item.id);
    children.set(item.parent_id, siblings);
  }
  const excluded = new Set<string>();
  const pending = editingId ? [editingId] : [];
  while (pending.length) {
    const id = pending.pop()!;
    if (excluded.has(id)) continue;
    excluded.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return items
    .filter((item) => item.is_active && !excluded.has(item.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
