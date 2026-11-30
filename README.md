# PTCGP Meta Tracker

Pokémon TCG Pocket tournament meta from [Limitless TCG](https://play.limitlesstcg.com/decks?game=POCKET).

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
