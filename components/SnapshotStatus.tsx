"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/utils/utils";

const REFRESH_DELAYS_MS = [2500, 4500] as const;

export function SnapshotStatus({
  snapshotTime,
  isStale,
}: {
  snapshotTime?: string;
  isStale: boolean;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!isStale || attempt >= REFRESH_DELAYS_MS.length) return;

    const delayMs = REFRESH_DELAYS_MS[attempt];
    const timer = setTimeout(() => {
      setAttempt((prev) => prev + 1);
      startTransition(() => {
        router.refresh();
      });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [isStale, attempt, router]);

  const isRefreshing =
    isStale && (attempt < REFRESH_DELAYS_MS.length || isPending);

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full bg-energy",
          isRefreshing && "animate-pulse",
        )}
      />
      {snapshotTime
        ? `Cached hourly · ${snapshotTime} UTC${isRefreshing ? " · Updating…" : ""}`
        : "Refreshes hourly"}
    </span>
  );
}
