# Architecture

Next.js App Router + Bun. `app/page.tsx` calls `getPageData()` (Limitless HTML, 1h cache) and renders `MetaTable`.

- **UI**: Tailwind 4, shadcn wrappers on Base UI (`components.json` style `base-nova`). Look comes from `app/globals.css`, not Nova tokens.
- **Table**: TanStack Table + nuqs (`q`, `min`, `sort`, `dir`). Sticky deck column keeps the name and role tag in view. Champ and Top 4 rates are a fail-soft sample of recent large Limitless events.
- **Lint/format**: oxlint + oxfmt.

| Path                    | Role                                  |
| ----------------------- | ------------------------------------- |
| `utils/crawler.ts`      | Scrape + parse meta HTML              |
| `utils/champions.ts`    | Sample recent 32+ player events       |
| `utils/deckStats.ts`    | Wilson floor, roles, champ join       |
| `components/MetaTable/` | Search, appearance rail, sort         |
| `components/ui/`        | Button, Input, Badge, Table, Skeleton |
