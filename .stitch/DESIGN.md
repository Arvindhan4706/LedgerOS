# LedgerOS Design System (Synthesized from Google Stitch)

**Stitch Project ID:** `16916590776487709455`  
**Design System Asset:** `assets/1095052911104383160` ("LedgerOS Precision Financial System")

## 1. Visual Direction
- **Aesthetic**: Precision Financial SaaS combining Linear's keyboard-first speed, Stripe's tabular financial clarity, and Notion's structured workspace hierarchy.
- **Zero-State First**: Every newly registered account starts with zero fabricated financial records. Empty states provide clear, contextual next actions.

## 2. Color Tokens
### Light Theme
- `--bg-canvas`: `#f6f6f8` (subtle cool slate canvas)
- `--bg-surface`: `#ffffff` (cards, sidebar, modals)
- `--bg-muted`: `#f8fafc` (table headers, secondary panels)
- `--border-subtle`: `#e2e8f0` (1px crisp borders)
- `--text-primary`: `#0f172a` (slate-900)
- `--text-secondary`: `#475569` (slate-600)
- `--text-muted`: `#64748b` (slate-500)
- `--primary`: `#4338ca` (indigo-700)
- `--primary-hover`: `#3730a3`
- `--success`: `#059669` (emerald-600)
- `--warning`: `#d97706` (amber-600)
- `--danger`: `#e11d48` (rose-600)

### Dark Theme
- `--bg-canvas`: `#14131f`
- `--bg-surface`: `#1b1a29`
- `--bg-muted`: `#232234`
- `--border-subtle`: `#2e2d42`
- `--text-primary`: `#f8fafc`
- `--text-secondary`: `#cbd5e1`
- `--text-muted`: `#94a3b8`
- `--primary`: `#6366f1` (indigo-500)

## 3. Typography
- **Display / Headings**: `Plus Jakarta Sans` (`--font-display`)
- **Body / UI**: `Inter` (`--font-sans`)
- **Financial Numbers / Codes**: `JetBrains Mono` (`--font-mono`) with `font-variant-numeric: tabular-nums` on all currency amounts, invoice numbers, quantities, and dates.

## 4. Layout & Elevation
- **Sidebar**: `w-64` sticky left navigation (`bg-surface border-r border-subtle`), grouped into Overview, Billing, Operations, Finance, System, plus Business Switcher and `Cmd+K` Global Search.
- **Cards**: `rounded-xl` (`0.75rem`), `1px` border, `shadow-sm`, generous `p-5` / `p-6` padding.
- **Interactive Controls**: `rounded-lg` (`0.5rem`), `transition-colors duration-150`, focus rings in `primary`.
- **Responsive**: Collapsible mobile drawer navigation, card-stacked mobile tables, touch-friendly targets (`>= 40px`).
