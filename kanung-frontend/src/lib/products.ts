import { API_URL } from "./api.ts";

export const STATUS_LABEL = { ACTIVE: "On the website", DRAFT: "Draft", ARCHIVED: "Archived" } as const;

/** Uploaded photos are stored as "/uploads/..." on the API server. */
export const imageSrc = (url: string) => (url.startsWith("/") ? `${API_URL}${url}` : url);
