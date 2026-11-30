"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error:", error);
  }, [error]);

  return (
    <main className="container mx-auto flex min-h-[60vh] max-w-5xl items-center justify-center px-4 py-8">
      <div
        role="alert"
        className="w-full max-w-lg rounded-lg border border-dashed px-6 py-10 text-center"
      >
        <p className="text-[0.65rem] font-semibold tracking-[0.22em] text-foil uppercase">
          Connection error
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">
          Meta data didn&apos;t load
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Limitless may be temporarily unavailable. Try again in a moment.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={() => reset()}>Try again</Button>
          <Button onClick={() => window.location.reload()} variant="outline">
            Reload page
          </Button>
        </div>
      </div>
    </main>
  );
}
