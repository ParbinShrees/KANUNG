import type { ReactNode } from "react";
import NoAccessPage from "../pages/NoAccessPage.tsx";
import { useAuth } from "./AuthContext.tsx";
import type { Area } from "./menu.ts";

// Use inside RequireAuth. The API refuses the data anyway; this keeps the page from showing.
export default function RequireArea({ area, children }: { area: Area; children: ReactNode }) {
  const { user } = useAuth();
  return user?.areas.includes(area) ? children : <NoAccessPage />;
}
