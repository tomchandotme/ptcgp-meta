import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageShell } from "@/components/PageChrome";

export default function Loading() {
  return (
    <PageShell>
      <output className="sr-only">Loading meta data…</output>

      <div className="mb-5 flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <Skeleton className="h-3 w-44" />
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="hidden shrink-0 flex-col gap-2 sm:flex">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>

      <Skeleton className="mb-6 h-14 w-full rounded-lg" />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>

      <div className="w-full space-y-6">
        <div className="space-y-6 border-b pb-5">
          <div className="space-y-3">
            <div className="space-y-1">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <div className="space-y-1">
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-3 w-56" />
              </div>
              <div className="grid grid-cols-3 overflow-hidden rounded-md border">
                <Skeleton className="h-14 rounded-none" />
                <Skeleton className="h-14 rounded-none" />
                <Skeleton className="h-14 rounded-none" />
              </div>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-52" />
              </div>
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-7 w-24" />
          </div>

          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table className="w-full min-w-[64rem] table-fixed lg:min-w-full">
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Deck</TableHead>
                  <TableHead className="text-center">Count</TableHead>
                  <TableHead className="text-center">Share</TableHead>
                  <TableHead className="text-center">Record</TableHead>
                  <TableHead className="text-center">Champ</TableHead>
                  <TableHead className="text-center">Top 4</TableHead>
                  <TableHead className="text-center">Safe WR</TableHead>
                  <TableHead className="text-center">Win Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 10 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-14 w-16 rounded-sm" />
                        <div className="space-y-1">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-20" />
                          <Skeleton className="h-3 w-16 rounded-full" />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-8" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-12" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-10" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-10" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-4 w-12" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="mx-auto h-5 w-14 rounded-full" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
