import { Link } from "react-router-dom";

export default function NoAccessPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-3xl font-bold">You do not have access</h1>
      <p className="mt-2 text-gray-600">Your role cannot use this page. Ask an administrator if you need it.</p>
      <Link to="/admin" className="mt-4 inline-block text-blue-700 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
        Back to the back office
      </Link>
    </main>
  );
}
