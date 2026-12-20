import { Link } from "react-router-dom";

export default function NoAccessPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <h1 className="text-2xl font-semibold">You do not have access</h1>
      <p className="mt-2 text-shop-muted">Your role cannot use this page. Ask an administrator if you need it.</p>
      <Link to="/admin" className="mt-4 inline-block rounded text-shop-ink underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-ink">
        Back to the back office
      </Link>
    </main>
  );
}
