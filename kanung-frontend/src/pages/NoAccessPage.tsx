import { ButtonLink, PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

export default function NoAccessPage() {
  const { t } = useT();
  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <PageHeader title={t("You do not have access")} description={t("Your role cannot use this page. Ask an administrator if you need it.")} />
      <ButtonLink to="/admin" variant="secondary" className="mt-6">
        {t("Back to the back office")}
      </ButtonLink>
    </main>
  );
}
