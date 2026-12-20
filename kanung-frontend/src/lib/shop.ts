import { useEffect, useState } from "react";
import { apiFetch } from "./api.ts";

export interface ShopCategory {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}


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
