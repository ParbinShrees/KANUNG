// Placeholder for back-office pages whose task is not built yet.
export default function ComingSoonPage({ title }: { title: string }) {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-gray-600">Coming soon.</p>
    </main>
  );
}
