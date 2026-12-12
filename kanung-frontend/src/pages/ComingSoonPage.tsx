// Placeholder for back-office pages whose task is not built yet.
export default function ComingSoonPage({ title }: { title: string }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-stone-600">Coming soon</p>
    </main>
  );
}
