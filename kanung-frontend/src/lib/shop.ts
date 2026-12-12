import { useEffect, useState } from "react";
import { apiFetch } from "./api.ts";

export interface ShopCategory {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}

export const shopButton =
  "inline-flex items-center justify-center rounded-lg px-5 py-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary focus-visible:ring-offset-2 focus-visible:ring-offset-shop-bg";

/** Loads a public API path; `data` is null while loading, `error` is set when it fails. */
export function useShopData<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({ path: null, data: null, error: null });
  useEffect(() => {
    if (!path) return;
    let live = true;
    apiFetch<T>(path)
      .then((data) => live && setState({ path, data, error: null }))
      .catch((err: unknown) => live && setState({ path, data: null, error: err instanceof Error ? err.message : "Could not load." }));
    return () => {
      live = false;
    };
  }, [path]);
  // Ignore a result that belongs to an older path while the new one loads.
  return state.path === path ? state : { data: null, error: null };
}

export const shopInput =
  "w-full rounded-lg border border-shop-line bg-white px-3 py-2 text-shop-ink focus:border-shop-primary focus:outline-none focus:ring-1 focus:ring-shop-primary";
