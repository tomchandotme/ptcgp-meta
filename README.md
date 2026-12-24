# PTCGP Meta Tracker

Pokémon TCG Pocket tournament meta analytics powered by [Limitless TCG](https://play.limitlesstcg.com/decks?game=POCKET).

## Features

- **Set, Format & Grouping Controls**: Switch across expansion sets, `Standard` / `NOEX` formats, and `Variants` vs. combined `Archetypes` views via URL query params (`?set=`, `&format=`, `&combine=1`).
- **Statistically Honest Metrics**: Canonical `deck.id` slug joins, 95% Wilson confidence floor (`Safe WR`), decisive (no-tie) win rate, and field-size-adjusted Top-4 Performance Index sampled from completed, single-deck Standard events (`32+` players) within the active set window.
- **Interactive Meta Explorer**: Summary KPI strip, role & finish filters (`nuqs` URL state), collapsible Share-vs-Win-Rate quadrant chart, and a slide-over Deck Detail Drawer with recent top-8 tournament finishes.

## Development

Needs [Bun](https://bun.sh/) (`packageManager` is `bun@1.3.14`).

```bash
bun install
bun dev
```

```bash
bun lint          # oxlint
bun format        # oxfmt
bun format:check
bun test
bun typecheck
bun check         # lint + typecheck + test + format:check
bun run build
```

Stack: Next.js 16, React 19, Tailwind 4, Base UI (shadcn), TanStack Table, nuqs, cheerio.

See [docs/CODEMAPS/architecture.md](docs/CODEMAPS/architecture.md).
