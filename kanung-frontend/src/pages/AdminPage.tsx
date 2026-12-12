import ApiStatus from "../components/ApiStatus.tsx";

// Back-office home, open to every signed-in role (not in the menu). Placeholder content.
export default function AdminPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-3xl font-bold">Back office</h1>
      <p className="mt-2 text-gray-600">Inventory management coming soon.</p>
      <div className="mt-4">
        <ApiStatus />
      </div>
    </main>
  );
}
