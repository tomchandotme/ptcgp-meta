"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Layers, Loader2 } from "lucide-react";
import type { MetaFormat, SelectOption } from "@/utils/crawler";
import { cn } from "@/utils/utils";

interface MetaScopeControlsProps {
  setCode?: string;
  defaultSetCode?: string;
  format: MetaFormat;
  combine: boolean;
  availableSets: SelectOption[];
  availableFormats: SelectOption[];
}

export function MetaScopeControls({
  setCode,
  defaultSetCode,
  format,
  combine,
  availableSets,
  availableFormats,
}: MetaScopeControlsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const updateScope = (updates: {
    set?: string | null;
    format?: MetaFormat;
    combine?: boolean;
  }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.set !== undefined) {
      if (
        !updates.set ||
        (defaultSetCode &&
          updates.set.toUpperCase() === defaultSetCode.toUpperCase())
      ) {
        params.delete("set");
      } else {
        params.set("set", updates.set);
      }
    }

    if (updates.format !== undefined) {
      if (updates.format === "STANDARD") {
        params.delete("format");
      } else {
        params.set("format", updates.format);
      }
    }

    if (updates.combine !== undefined) {
      if (updates.combine) {
        params.set("combine", "1");
      } else {
        params.delete("combine");
      }
    }

    const qs = params.toString();
    startTransition(() => {
      router.replace(qs ? `/?${qs}` : "/", { scroll: false });
    });
  };

  const activeSet = setCode ?? defaultSetCode ?? availableSets[0]?.value ?? "";
  const formats: SelectOption[] =
    availableFormats.length > 0
      ? availableFormats
      : [
          { value: "STANDARD", label: "Standard" },
          { value: "NOEX", label: "NOEX" },
        ];

  return (
    <section
      aria-label="Meta dataset scope"
      className={cn(
        "mb-6 flex flex-col gap-3 rounded-lg border bg-card/60 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
        isPending && "opacity-75 transition-opacity",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        {availableSets.length > 0 ? (
          <label className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-xs sm:flex-initial">
            <span className="shrink-0 font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Set
            </span>
            <select
              aria-label="Select expansion set"
              value={activeSet}
              disabled={isPending}
              onChange={(e) => updateScope({ set: e.target.value })}
              className="h-8 min-w-0 flex-1 cursor-pointer truncate rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-wait"
            >
              {availableSets.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <fieldset
          aria-label="Tournament format"
          className="inline-flex h-8 items-center rounded-md border bg-background p-0.5"
        >
          {formats.map((opt) => {
            const value: MetaFormat =
              opt.value.toUpperCase() === "NOEX" ? "NOEX" : "STANDARD";
            const active = format === value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={isPending}
                aria-pressed={active}
                onClick={() => updateScope({ format: value })}
                className={cn(
                  "h-full cursor-pointer rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active
                    ? "bg-energy/15 text-energy"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </fieldset>
      </div>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        {isPending ? (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
            Updating…
          </span>
        ) : null}

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <Layers aria-hidden="true" className="size-3" />
            View
          </span>
          <fieldset
            aria-label="Deck grouping mode"
            className="inline-flex h-8 items-center rounded-md border bg-background p-0.5"
          >
            <button
              type="button"
              disabled={isPending}
              aria-pressed={!combine}
              onClick={() => updateScope({ combine: false })}
              className={cn(
                "h-full cursor-pointer rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                !combine
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Variants
            </button>
            <button
              type="button"
              disabled={isPending}
              aria-pressed={combine}
              onClick={() => updateScope({ combine: true })}
              className={cn(
                "h-full cursor-pointer rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                combine
                  ? "bg-foil/15 text-foil"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Archetypes
            </button>
          </fieldset>
        </div>
      </div>
    </section>
  );
}
