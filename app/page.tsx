import { getPageData } from "@/utils/crawler";
import { MetaTable } from "@/components/MetaTable";
import { PageFooter, PageHeader, PageShell } from "@/components/PageChrome";
import { ReloadButton } from "@/components/ReloadButton";

export default async function Home() {
  const { rows: data, set: currentSet } = await getPageData();

  if (!data || data.length === 0) {
    return (
      <PageShell>
        <PageHeader />

        <div className="bg-card flex min-h-100 flex-col items-center justify-center rounded-lg border border-dashed px-6 text-center">
          <p className="text-foil text-[0.65rem] font-semibold tracking-[0.22em] uppercase">
            No data
          </p>
          <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight">
            No decks to show
          </h2>
          <p className="text-muted-foreground mt-2 max-w-sm text-sm">
            Limitless did not return a meta table. It may be between tournaments
            — try again shortly.
          </p>
          <ReloadButton className="mt-6" />
        </div>

        <PageFooter />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader set={currentSet} />

      <MetaTable data={data} />

      <PageFooter />
    </PageShell>
  );
}
