# Architecture

Next.js App Router + Bun. `app/page.tsx` calls `getPageData()` (Limitless HTML, 1h cache) and renders `MetaTable`.

- **UI**: Tailwind 4, shadcn wrappers on Base UI (`components.json` style `base-nova`). Look comes from `app/globals.css`, not Nova tokens.
- **Table**: TanStack Table + nuqs (`q`, `min`, `sort`, `dir`).
- **Lint/format**: oxlint + oxfmt.

| Path                    | Role                                  |
| ----------------------- | ------------------------------------- |
| `utils/crawler.ts`      | Scrape + parse                        |
| `components/MetaTable/` | Search, appearance rail, sort         |
| `components/ui/`        | Button, Input, Badge, Table, Skeleton |
