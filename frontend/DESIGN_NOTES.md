# Frontend Design System — ProcessTwin AI (Daylight Operational Precision)

Grounded in the actual domain of **ProcessTwin AI**: an enterprise Process Mining, Predictive Analytics, and Digital Twin operations workbench (Celonis / Palantir Foundry / Linear Light / Braun industrial instrument aesthetic). Built with `yassirHam/frontend-skills` (`frontend-design`, `impeccable` Operate mode, `design-motion-principles`).

## 1. Visual Direction
- **Lighting & Mood:** Crisp Daylight Operational Workbench — high legibility in bright offices and ENSAH lecture-hall projectors.
- **Surface Hierarchy:** Warm architectural stone-paper canvas (`#F6F5F1`), pure white elevated sheets (`#FFFFFF`) with hairline borders (`#E2E0D8`), and muted stone control wells (`#ECEAE3`).
- **Geometry:** Clean `10px` sheet radius, `6px` inner controls (`inner = outer - padding`), zero sci-fi HUD brackets, zero dark neon glows.

## 2. Color Palette
| Token | Hex | Role |
|---|---|---|
| `--bg-canvas` | `#F6F5F1` | Application workspace canvas |
| `--bg-sidebar` | `#EFEDE7` | Left navigation rail |
| `--bg-surface` | `#FFFFFF` | Primary data sheets & inspectors |
| `--bg-well` | `#F1EFE9` | Input wells, table headers, subtle tracks |
| `--border` | `#E2E0D8` | 1px structural hairline |
| `--ink` | `#141413` | Primary graphite ink |
| `--ink-2` | `#52514C` | Secondary labels & body copy |
| `--ink-3` | `#7A7870` | Muted axis ticks & metadata |
| `--accent` | `#1D4ED8` | Primary enterprise cobalt (CTAs, active nav, simulated twin) |
| `--teal` | `#0F766E` | Verified savings, SLA compliance, positive deltas |
| `--crimson` | `#DC2626` | Bottlenecks, SLA breaches, rework loops |
| `--amber` | `#B45309` | Rework incidence, medium delay risk, warnings |

## 3. Typography (Self-Hosted `@fontsource`)
- **Display & Headings:** `Plus Jakarta Sans` (600/700, `-0.025em` tracking, sentence case).
- **Body & UI:** `IBM Plex Sans` (400/500/600, max 72ch measure).
- **Data & Telemetry:** `JetBrains Mono` (`tabular-nums`) strictly for numerical measurements, PO IDs, and percentages.
