import { useLocation } from "react-router-dom";
import ApiStatus from "../components/ApiStatus.tsx";
import { noticeClass } from "../lib/ui.ts";

// Back-office home, open to every signed-in role (not in the menu). Placeholder content.
export default function AdminPage() {
  // Set by pages that send the user here after an action, e.g. a password change.
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      {notice && (
        <p role="status" className={`mb-6 max-w-md ${noticeClass("success")}`}>
          {notice}
        </p>
      )}
      <h1 className="text-2xl font-semibold">Back office</h1>
      <p className="mt-2 text-stone-600">Inventory management coming soon.</p>
      <div className="mt-4">
        <ApiStatus />
      </div>
    </main>
  );
}
