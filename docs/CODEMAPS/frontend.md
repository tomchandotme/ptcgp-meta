# Frontend Codemap

**Last Updated:** 2026-08-02
**Framework:** Next.js 16 (App Router) / React 19

## Component Hierarchy

- `app/layout.tsx`: Root layout with `ThemeProvider` and `Header` (`ThemeToggle`).
- `app/page.tsx`: Main landing page (Server Component); calls `getPageData()`.
  - `PageChrome.tsx`: Shared `PageShell` / `PageHeader` / `PageFooter`. `PageHeader` turns the scraped set label into a hero (set code, name, tournament/player/match totals) via `parseSetInfo()`.
  - `components/ReloadButton.tsx`: Client-side full reload used by the empty state.
  - `components/MetaTable/`: Main interactive data component (Client Component).
    - `columns.tsx` / `SortableHeader.tsx`: Column definitions; share bars scale against the most-played deck.
    - `TableKey.tsx`: Accessible "how to read this table" disclosure with column definitions and win-rate tier legend.
    - `ui/table.tsx`: Presentational table components; headers stick below the site header on desktop.
    - `ui/slider.tsx`: Filtering control for minimum appearances (thumb labelled via `aria-labelledby`).
    - `ui/input.tsx`: Deck name search.
    - `ui/badge.tsx`: Win rate status indicators (`WIN_RATE_TIERS` in `utils/utils.ts`).

## Key Technologies

- **UI Components**: Tailwind CSS 4, Radix UI primitives.
- **Data Tables**: `@tanstack/react-table` for sorting and structure.
- **URL State**: `nuqs` for shareable filter/sort query params.
- **Icons**: `lucide-react`.
- **Theming**: `next-themes` for dark/light/system mode (`ThemeToggle` uses `resolvedTheme`).

## State Management

- **URL State (`nuqs`)**: `MetaTable` syncs search (`q`), min appearances (`min`), and sort (`sort` / `dir`) via module-scoped `useQueryStates` parsers (`NuqsAdapter` in `app/layout.tsx`). Defaults are omitted from the URL.
- **Server Data**: Pre-fetched in `app/page.tsx` via `getPageData()` and passed as props. Filtering/sorting remain client-side.
- **Derived UI**: The results toolbar announces the visible/total deck count, exposes a reset action while filters are active, and keeps the share-bar scale stable against the unfiltered maximum share.
