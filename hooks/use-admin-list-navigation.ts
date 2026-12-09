import { useRef } from "react";
import { useRouter } from "next/router";

/** Keep list context in the URL; batch filter/page updates from the same event. */
export default function useAdminListNavigation<
  T extends Record<string, string | number>,
>(defaults: T) {
  const router = useRouter();
  const values = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const value = router.query[key];
    if (typeof value !== "string") continue;
    values[key as keyof T] = (
      typeof defaults[key] === "number"
        ? Math.max(1, Math.min(100000, Number.parseInt(value, 10) || 1))
        : value.slice(0, 200)
    ) as T[keyof T];
  }
  const pending = useRef<Partial<T> | null>(null);

  function set<K extends keyof T>(key: K, value: T[K]) {
    const queued = pending.current !== null;
    pending.current ??= {};
    pending.current[key] = value;
    if (queued) return;
    queueMicrotask(() => {
      // A preceding shallow transition may have updated the URL before React
      // renders its new query. Merge with the current address to retain it.
      const query: Record<string, string> = Object.fromEntries(
        new URL(window.location.href).searchParams,
      );
      for (const [name, next] of Object.entries(pending.current ?? {})) {
        if (next === defaults[name]) delete query[name];
        else query[name] = String(next);
      }
      pending.current = null;
      void router.replace({ pathname: router.pathname, query }, undefined, {
        shallow: true,
        scroll: false,
      });
    });
  }

  return { values, set };
}
