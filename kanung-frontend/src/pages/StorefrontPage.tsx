import ApiStatus from "../components/ApiStatus.tsx";

// Placeholder storefront. Product listing comes in Task 6.
export default function StorefrontPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-3xl font-bold">KANUNG</h1>
      <p className="mt-2 text-gray-600">Storefront coming soon.</p>
      <div className="mt-4">
        <ApiStatus />
      </div>
    </main>
  );
}
