"use client";

import { Button } from "@/components/ui/button";

export function ReloadButton({ className }: { className?: string }) {
  return (
    <Button className={className} onClick={() => window.location.reload()}>
      Reload page
    </Button>
  );
}
