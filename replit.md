# AI Trading System V5

A professional multi-market algorithmic trading dashboard with AI-powered signal generation, portfolio management, risk controls, and real-time analytics across NSE (Kenya), JSE (South Africa), USA, China, and Asian markets.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + TailwindCSS + Recharts + Framer Motion + shadcn/ui
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Routing: wouter

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth)
- `lib/api-client-react/src/generated/` — generated React Query hooks
- `lib/api-zod/src/generated/api.ts` — generated Zod schemas (server-side validation)
- `lib/db/src/schema/` — Drizzle table definitions (trades, positions, markets, signals, risk, alerts, settings)
- `artifacts/api-server/src/routes/` — Express route handlers (portfolio, trades, markets, risk, analytics, alerts, settings)
- `artifacts/trading-dashboard/src/pages/` — Frontend pages (dashboard, trades, markets, portfolio, risk, analytics, alerts, settings)

## Architecture decisions

- All routes validated with Zod schemas generated from OpenAPI spec — no hand-written types
- Numeric columns stored as `numeric(precision, scale)` strings in DB and converted to `Number()` at the route layer
- The `lib/api-zod/src/index.ts` exports only from `./generated/api` (not `./generated/types`) to avoid TypeScript ambiguity — orval `mode: "single"` for the zod target
- Risk settings and system settings auto-initialize on first GET if the table is empty (no explicit seeding required)
- Kill switch endpoint sets `killSwitchActive = true` in risk_settings AND `tradingEnabled = false` in system_settings

## Product

- Dashboard with live portfolio value, P&L, win rate, opportunity index, market regime, performance chart
- Trade management: place, monitor, update (stop-loss/take-profit), and close trades
- Markets: per-market status (NSE/JSE/NYSE/NASDAQ/SSE/HKEX/TSE), watchlist, AI signal feed with per-agent scores
- Portfolio: open positions table, time-series performance chart, by-market breakdown
- Risk: real-time drawdown/exposure metrics, risk mode selector (safe/balanced/aggressive/compound), risk parameter sliders
- Analytics: Sharpe ratio, win rate, profit factor, AI accuracy, per-agent performance
- Alerts: price/PnL/drawdown/signal alerts via email/telegram/WhatsApp/in-app
- Settings: execution mode (live/paper), broker config, market enablement, emergency kill switch

## Gotchas

- Always run `pnpm --filter @workspace/api-spec run codegen` after changing `openapi.yaml`
- After codegen, manually ensure `lib/api-zod/src/index.ts` only has `export * from "./generated/api"` (codegen may re-add types export)
- Restart the API server workflow after adding new routes — it builds on startup

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
