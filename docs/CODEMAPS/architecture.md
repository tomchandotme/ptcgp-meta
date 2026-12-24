# Architecture

Next.js 16 App Router + Bun. `app/page.tsx` (`revalidate = 3600`) reads URL scope params (`set`, `format`, `combine`), calls `getPageData()` (atomic 1h cached snapshot via `unstable_cache`), and renders `MetaScopeControls` + `MetaTable`.

- **UI**: Tailwind 4, shadcn wrappers on Base UI (`components.json` style `base-nova`). Look comes from `app/globals.css`, not Nova tokens.
- **Data pipeline**:
  - `utils/crawler.ts` scrapes Limitless meta HTML (`game=POCKET`, optional `set`, `format=STANDARD|NOEX`, `combine=true`), extracts canonical `deckId` slugs, drops invalid 0-game win rates, and parses available sets/formats.
  - `utils/champions.ts` samples up to 16 completed, single-deck Standard events (`32+` players) bounded to the active set's tournament count, with `HTTP 429`/5xx backoff + backfill, keyed by `deck.id` (and rolled up to archetype slugs when `combine=true`).
  - `utils/deckStats.ts` joins by `deckId`, computes 95% Wilson lower/upper bounds, decisive (no-tie) WR, field-size-adjusted Top-4 Index, and mutually exclusive roles (`champion`, `staple`, `contender`, `sleeper`, `trap`).
- **Table & Visuals**: TanStack Table + nuqs (`q`, `min`, `cut`, `role`, `sort`, `dir`). Includes 4-card `MetaSummaryStrip`, collapsible SVG `MetaQuadrantChart` (Share vs. Win Rate), sortable `Safe WR` (95% Wilson floor), Base UI `DeckDetailDrawer`, and Base UI `TableKey`.
- **SEO**: Dynamic `generateMetadata()`, dynamic `app/opengraph-image.tsx`, `app/sitemap.ts`, and `app/robots.ts`.
- **Lint/format/CI**: oxlint + oxfmt + `tsc --noEmit` + `bun test` + `bun run build`.

| Path                               | Role                                             |
| ---------------------------------- | ------------------------------------------------ |
| `utils/crawler.ts`                 | Scrape + parse meta HTML, atomic 1h cache        |
| `utils/champions.ts`               | Sample Standard single-deck 32+ player events    |
| `utils/deckStats.ts`               | Wilson CI, Top-4 index, roles, slug/rollup join  |
| `components/MetaScopeControls.tsx` | Set, format (Standard/NOEX), Variants/Archetypes |
| `components/MetaTable/`            | Summary, filters, quadrant map, table, drawer    |
| `components/ui/`                   | Button, Input, Badge, Table, Skeleton            |
| `app/opengraph-image.tsx`          | Dynamic social preview card                      |
