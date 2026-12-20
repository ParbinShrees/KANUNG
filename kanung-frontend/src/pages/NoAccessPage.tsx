import { ButtonLink, PageHeader } from "../components/ui.tsx";

export default function NoAccessPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <PageHeader title="You do not have access" description="Your role cannot use this page. Ask an administrator if you need it." />
      <ButtonLink to="/admin" variant="secondary" className="mt-6">
        Back to the back office
      </ButtonLink>
    </main>
  );
}
