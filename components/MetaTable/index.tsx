"use client";

import { useMemo, useState } from "react";
import {
  SortingState,
  Updater,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { MoveHorizontal, RotateCcw, Search, X } from "lucide-react";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  throttle,
  useQueryStates,
} from "nuqs";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { ChampionSampleMeta, ParsedMetaRow } from "@/utils/crawler";
import { DECK_ROLES } from "@/utils/deckStats";
import { getColumns, getRecordLanes } from "./columns";
import { TableKey } from "./TableKey";
import { AppearanceSlider } from "./AppearanceSlider";
import { FinishCutRail } from "./FinishCutRail";
import { MetaSummaryStrip } from "./MetaSummaryStrip";
import { MetaQuadrantChart } from "./MetaQuadrantChart";
import { DeckDetailDrawer } from "./DeckDetailDrawer";
import {
  DEFAULT_MIN_APPEARANCE,
  appearanceHelpText,
  snapToAppearanceStop,
} from "./appearanceStops";
import {
  DEFAULT_FINISH_CUT,
  DEFAULT_ROLE_FILTER,
  FINISH_CUTS,
  ROLE_FILTERS,
  countFinishCuts,
  countRoles,
  finishHelpText,
  matchesTableFilters,
} from "./tableFilters";
import { cn, formatNumber, parseDeckName } from "@/utils/utils";

const SORTABLE_COLUMNS = [
  "count",
  "sharePercent",
  "total",
  "champPercent",
  "topFourPercent",
  "wilsonLowerPercent",
  "winPercent",
] as const;

type SortableColumn = (typeof SORTABLE_COLUMNS)[number];

const DEFAULT_SORT_ID: SortableColumn = "sharePercent";
const DEFAULT_SORT_DIR = "desc" as const;

const urlReplaceThrottle = {
  history: "replace" as const,
  limitUrlUpdates: throttle(300),
  clearOnDefault: true,
};

// Parsers must be module-scope so useQueryStates keeps a stable keyMap.
const tableParsers = {
  q: parseAsString.withDefault("").withOptions(urlReplaceThrottle),
  min: parseAsInteger
    .withDefault(DEFAULT_MIN_APPEARANCE)
    .withOptions(urlReplaceThrottle),
  sort: parseAsStringLiteral(SORTABLE_COLUMNS)
    .withDefault(DEFAULT_SORT_ID)
    .withOptions({ clearOnDefault: true, history: "replace" }),
  dir: parseAsStringLiteral(["asc", "desc"] as const)
    .withDefault(DEFAULT_SORT_DIR)
    .withOptions({ clearOnDefault: true, history: "replace" }),
  cut: parseAsStringLiteral(FINISH_CUTS)
    .withDefault(DEFAULT_FINISH_CUT)
    .withOptions({ clearOnDefault: true, history: "replace" }),
  role: parseAsStringLiteral(ROLE_FILTERS)
    .withDefault(DEFAULT_ROLE_FILTER)
    .withOptions({ clearOnDefault: true, history: "replace" }),
};

function isSortableColumn(id: string): id is SortableColumn {
  return (SORTABLE_COLUMNS as readonly string[]).includes(id);
}

export function MetaTable({
  data,
  championSample,
  combine = false,
}: {
  data: ParsedMetaRow[];
  championSample?: ChampionSampleMeta;
  combine?: boolean;
}) {
  const [filters, setFilters] = useQueryStates(tableParsers);
  const { q: searchTerm, min: minQuery, sort, dir, cut, role } = filters;
  const minAppearance = snapToAppearanceStop(minQuery);
  const [selectedDeck, setSelectedDeck] = useState<ParsedMetaRow | null>(null);

  const sorting = useMemo<SortingState>(
    () => [{ id: sort, desc: dir === "desc" }],
    [sort, dir],
  );

  const setSorting = (updater: Updater<SortingState>) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    const first = next[0];
    if (!first || !isSortableColumn(first.id)) {
      void setFilters({
        sort: DEFAULT_SORT_ID,
        dir: DEFAULT_SORT_DIR,
      });
      return;
    }
    void setFilters({
      sort: first.id,
      dir: first.desc ? "desc" : "asc",
    });
  };

  const placeholder = useMemo(() => {
    const examples = data
      .slice(0, 2)
      .map((row) => parseDeckName(row.deck)[0])
      .filter((name): name is string => Boolean(name));

    return examples.length > 0
      ? `Try ${examples.join(" or ")}…`
      : "Search by Pokémon or deck name…";
  }, [data]);

  const maxSharePercent = useMemo(
    () =>
      data.reduce((max, row) => Math.max(max, row.sharePercent ?? 0), 0) || 1,
    [data],
  );

  const recordLanes = useMemo(() => getRecordLanes(data), [data]);

  const tableColumns = useMemo(
    () =>
      getColumns(maxSharePercent, championSample, recordLanes, setSelectedDeck),
    [maxSharePercent, championSample, recordLanes],
  );

  const filterState = useMemo(
    () => ({
      query: searchTerm,
      minAppearance,
      cut,
      role,
    }),
    [cut, minAppearance, role, searchTerm],
  );

  const filteredData = useMemo(
    () => data.filter((row) => matchesTableFilters(row, filterState)),
    [data, filterState],
  );

  const finishCounts = useMemo(
    () =>
      countFinishCuts(data, {
        query: searchTerm,
        minAppearance,
        role,
      }),
    [data, minAppearance, role, searchTerm],
  );

  const roleCounts = useMemo(
    () =>
      countRoles(data, {
        query: searchTerm,
        minAppearance,
        cut,
      }),
    [cut, data, minAppearance, searchTerm],
  );

  const table = useReactTable({
    data: filteredData,
    columns: tableColumns,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: {
      sorting,
    },
  });

  const hasRows = table.getRowModel().rows.length > 0;
  const hasSearch = searchTerm.trim() !== "";
  const canClearFilters =
    hasSearch ||
    minAppearance !== DEFAULT_MIN_APPEARANCE ||
    cut !== DEFAULT_FINISH_CUT ||
    role !== DEFAULT_ROLE_FILTER;

  const clearFilters = () =>
    void setFilters({
      q: "",
      min: DEFAULT_MIN_APPEARANCE,
      cut: DEFAULT_FINISH_CUT,
      role: DEFAULT_ROLE_FILTER,
    });

  return (
    <div className="w-full space-y-6">
      <MetaSummaryStrip
        rows={data}
        championSample={championSample}
        combine={combine}
      />

      <div className="space-y-4 border-b pb-5 md:space-y-6">
        <div className="space-y-3">
          <div className="space-y-1">
            <label
              htmlFor="search-decks"
              className="text-sm leading-none font-semibold tracking-tight"
            >
              Search
            </label>
            <p id="search-help" className="text-xs text-muted-foreground">
              Pokémon or deck name.
            </p>
          </div>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="search-decks"
              type="text"
              placeholder={placeholder}
              value={searchTerm}
              onChange={(e) => void setFilters({ q: e.target.value })}
              aria-describedby="search-help"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 pr-9 pl-9 placeholder:truncate"
            />
            {searchTerm && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Clear search"
                className="absolute top-1/2 right-1 h-7 w-7 -translate-y-1/2 hover:bg-transparent"
                onClick={() => void setFilters({ q: "" })}
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 md:gap-6">
          <div className="space-y-3">
            <div className="space-y-1">
              <span
                id="finish-cut-label"
                className="block text-sm leading-none font-semibold tracking-tight"
              >
                Finish
              </span>
              <p id="finish-cut-help" className="text-xs text-muted-foreground">
                {finishHelpText(cut)}
              </p>
            </div>
            <FinishCutRail
              value={cut}
              onChange={(next) => void setFilters({ cut: next })}
              counts={finishCounts}
              labelledBy="finish-cut-label"
              describedBy="finish-cut-help"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span
                  id="min-appearance-label"
                  className="block text-sm leading-none font-semibold tracking-tight"
                >
                  Minimum appearances
                </span>
                <p
                  id="min-appearance-help"
                  className="text-xs text-muted-foreground"
                >
                  {appearanceHelpText(minAppearance)}
                </p>
              </div>
              <div
                aria-hidden="true"
                className={cn(
                  "mt-[-2px] flex h-9 min-w-[3.25rem] items-center justify-center rounded-md border px-2 font-display text-lg font-semibold tabular-nums",
                  minAppearance === DEFAULT_MIN_APPEARANCE
                    ? "border-foil/35 bg-card text-foreground"
                    : "border-energy/40 bg-energy/10 text-energy",
                )}
              >
                {minAppearance === 0 ? "Any" : `≥${minAppearance}`}
              </div>
            </div>
            <AppearanceSlider
              value={minAppearance}
              onChange={(min) => void setFilters({ min })}
              labelledBy="min-appearance-label"
              describedBy="min-appearance-help"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Role
          </span>
          <button
            type="button"
            aria-pressed={role === "all"}
            onClick={() => void setFilters({ role: "all" })}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              role === "all"
                ? "border-foreground/30 bg-foreground/10 text-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            All roles
          </button>
          {DECK_ROLES.map((meta) => {
            const count = roleCounts[meta.id];
            const active = role === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  void setFilters({ role: active ? "all" : meta.id })
                }
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  active
                    ? meta.chipClass
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", meta.swatchClass)}
                />
                <span>{meta.label}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-75">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <MetaQuadrantChart rows={filteredData} onSelectDeck={setSelectedDeck} />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p
            className="min-w-0 text-xs text-muted-foreground"
            aria-live="polite"
            aria-atomic="true"
          >
            Showing{" "}
            <span className="font-mono font-semibold text-foreground">
              {formatNumber(filteredData.length)}
            </span>{" "}
            of <span className="font-mono">{formatNumber(data.length)}</span>{" "}
            {combine ? "archetypes" : "decks"}
          </p>

          <div className="flex shrink-0 items-center gap-1">
            <TableKey championSample={championSample} />
            {canClearFilters ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 px-2 text-xs"
                onClick={clearFilters}
              >
                <RotateCcw aria-hidden="true" />
                Reset filters
              </Button>
            ) : null}
          </div>
        </div>

        <p className="flex items-start gap-1.5 text-xs text-muted-foreground lg:hidden">
          <MoveHorizontal
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0"
          />
          <span>Swipe for more columns. Deck name stays put.</span>
        </p>

        <div className="relative w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg border bg-card lg:overflow-visible">
          <Table
            aria-label="Pokémon TCG Pocket deck meta statistics"
            className="w-full min-w-[64rem] table-fixed lg:min-w-full"
          >
            <colgroup>
              <col className="w-[23%]" />
              <col className="w-[8%]" />
              <col className="w-[9%]" />
              <col className="w-[15%]" />
              <col className="w-[9%]" />
              <col className="w-[9%]" />
              <col className="w-[12%]" />
              <col className="w-[15%]" />
            </colgroup>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow
                  key={headerGroup.id}
                  className="border-0 hover:bg-transparent"
                >
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const ariaSort =
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : header.column.getCanSort()
                            ? "none"
                            : undefined;
                    const isDeck = header.column.id === "deck";
                    const isFirst = headerGroup.headers[0] === header;
                    const isLast =
                      headerGroup.headers[headerGroup.headers.length - 1] ===
                      header;

                    return (
                      <TableHead
                        key={header.id}
                        className={cn(
                          "h-10 border-b bg-muted py-2",
                          "lg:sticky lg:top-14",
                          isDeck
                            ? "sticky left-0 z-20 min-w-52 border-r border-border/80 shadow-[2px_0_6px_-4px_rgba(0,0,0,0.22)] sm:min-w-60 lg:z-30 lg:min-w-0 lg:shadow-none"
                            : "px-1.5 text-center lg:z-20 lg:px-2",
                          isFirst && "rounded-tl-lg",
                          isLast && "rounded-tr-lg",
                        )}
                        aria-sort={ariaSort}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {hasRows ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} className="group">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          "py-3",
                          cell.column.id === "deck" &&
                            "sticky left-0 z-10 min-w-52 border-r border-border/80 bg-card shadow-[2px_0_6px_-4px_rgba(0,0,0,0.22)] group-hover:bg-muted/50 sm:min-w-60 lg:min-w-0 lg:shadow-none",
                          cell.column.id === "deck" &&
                            row.original.role === "champion" &&
                            "shadow-[inset_3px_0_0_0_var(--foil)]",
                          cell.column.id === "deck" &&
                            row.original.role === "trap" &&
                            "shadow-[inset_3px_0_0_0_#e11d48]",
                          cell.column.id !== "deck" &&
                            "px-1.5 text-center whitespace-nowrap lg:px-2",
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={tableColumns.length}
                    className="h-36 text-center"
                  >
                    <p className="font-medium text-foreground">
                      No decks match these filters
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Clear search, lower the appearance minimum, or show every
                      finish and role.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() =>
                        void setFilters({
                          q: "",
                          min: 0,
                          cut: DEFAULT_FINISH_CUT,
                          role: DEFAULT_ROLE_FILTER,
                        })
                      }
                    >
                      Show all decks
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <DeckDetailDrawer
        row={selectedDeck}
        onClose={() => setSelectedDeck(null)}
        championSample={championSample}
      />
    </div>
  );
}
