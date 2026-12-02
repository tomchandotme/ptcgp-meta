"use client";

import { Column } from "@tanstack/react-table";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/utils";

interface SortableHeaderProps<TData, TValue> {
  column: Column<TData, TValue>;
  title: string;
  align?: "start" | "center";
}

export const SortableHeader = <TData, TValue>({
  column,
  title,
  align = "start",
}: SortableHeaderProps<TData, TValue>) => {
  const isSorted = column.getIsSorted();
  const sortState =
    isSorted === "asc"
      ? "ascending"
      : isSorted === "desc"
        ? "descending"
        : "none";

  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`Sort by ${title}, currently ${sortState}`}
      className={cn(
        "h-8 data-[state=open]:bg-accent",
        align === "center" ? "mx-auto" : "-ml-3",
        isSorted && "font-semibold text-foil",
      )}
      onClick={() => column.toggleSorting(isSorted !== "desc")}
    >
      <span>{title}</span>
      {isSorted === "desc" ? (
        <ArrowDown aria-hidden="true" className="ml-2 h-3.5 w-3.5" />
      ) : isSorted === "asc" ? (
        <ArrowUp aria-hidden="true" className="ml-2 h-3.5 w-3.5" />
      ) : (
        <ArrowUpDown
          aria-hidden="true"
          className="ml-2 h-3.5 w-3.5 opacity-50"
        />
      )}
    </Button>
  );
};
