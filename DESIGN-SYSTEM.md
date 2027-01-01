# CoTrader 3000 Landing Page: Design System Reference

What the site actually ships, across all 16 pages. Last checked 2026-12-27.
If this file and the CSS disagree, the CSS wins: fix this file.

## Design inspiration

The current design is modelled on the landing page of **Folk** (the CRM): https://www.folk.app/,
found through Toolfolio. We borrowed the page structure and feel; the copy, data and colour palette
are our own. Started in commit `e157347`, merged to the whole site on 2026-11-29. That's where the
names `folk.css` and `folk.js` come from.

Other directions tried the same day and not used, each still on its own branch:
`landing-family` (family.co), `landing-steep` (steep.app), `landing-fold`, `landing-vesto`.

## How the files fit together

There is no build step. Vercel serves the committed files as they are.

| File | What it holds |
|---|---|
| `styles.css` | Colour variables, reset, `.wrap`, header, mobile menu, footer. Loaded by every page |
| `folk.css`, `folk.js` | Theme for every page except the homepage, loaded after the page's own `<style>`. The script adds the "On this page" list to posts |
| Inline `<style>` in each page | Styles only that page uses. The homepage's own design lives here |
| `sync-shared.py` | The one template for header and footer HTML. Edit it there, run it, commit the changed pages. `--check` verifies |
| `scripts/perf.mjs`, `SPEED-LOG.md` | Weekly speed check and its results |
| `robots.txt`, `sitemap.xml` | For search engines. Add new pages to the sitemap |
| `.vercelignore` | Keeps docs and scripts off the public site |

**Adding a page:** add it to `PAGES` in `sync-shared.py` and to `sitemap.xml`, give it a
`<link rel="canonical">`, and use `<main id="main" tabindex="-1">` (the skip link needs it).

## Colors

### Brand (blue)
| Token | Hex |
|---|---|
| `--blue-50` | `#eff6ff` |
| `--blue-200` | `#bfdbfe` |
| `--blue-600` | `#2563eb` |
| `--blue-700` | `#1d4ed8` |
| `--blue-800` | `#1e40af` |
| `--blue-900` | `#1e3a5f` |

### Semantic
| Token | Hex |
|---|---|
| `--green-50/100/200/500/600/700/800` | `#f0fdf4` `#dcfce7` `#bbf7d0` `#22c55e` `#16a34a` `#15803d` `#166534` |
| `--red-50/200/500/600/700` | `#fef2f2` `#fecaca` `#ef4444` `#dc2626` `#b91c1c` |
| `--amber-50/100/200/500/700/800` | `#fffbeb` `#fef3c7` `#fde68a` `#f59e0b` `#b45309` `#92400e` |

Semantic role: green = positive/win, red = negative/loss, amber = warning/caution. Never reused for anything else (no decorative green/red/amber).

Extra accents (index.html tag dots, Journal → Tags — decorative variety, not semantic): `--cyan-200 #a5f3fc` / `--cyan-500 #06b6d4`, `--violet-200 #ddd6fe` / `--violet-500 #8b5cf6`, `--rose-200 #fecdd3` / `--rose-500 #f43f5e`, `--emerald-200 #a7f3d0` (emerald dots reuse `--green-500`, no separate emerald-500 defined).

### Neutrals
| Token | Hex |
|---|---|
| `--ink` / `--gray-900` | `#111827` |
| `--gray-700` | `#1f2937` |
| `--gray-600` | `#374151` |
| `--gray-500` | `#6b7280` |
| `--gray-400` | `#9ca3af` |
| `--gray-300` | `#d1d5db` |
| `--gray-200` | `#e5e7eb` |
| `--gray-100` | `#f3f4f6` |
| `--gray-50` | `#f9fafb` |
| `--white` | `#ffffff` |

**Rule:** never introduce a fresh hex value anywhere on the site — pick the closest real step in the palette above. The only sanctioned exception is the logo's fixed `#231f20` fill, which is the literal brand-mark color, not a themeable token.

### Usage

- Headlines and main text: `--ink`. Secondary text: `--gray-600`. Small captions on white: `--gray-500`.
- On tinted backgrounds use `--gray-600` or darker. `--gray-500` on `--blue-50` is just under the 4.5:1 contrast minimum.
- Homepage tiles and panels use the pastels: blue, violet, amber, green, rose, cyan (50 to 200 steps).
- P&L: `--green-700` for gains, `--red-600` for losses.
- The final call to action on the homepage is the only dark section (`--ink`).

## Typography

General Sans from Fontshare, weights 400/500/600/700, with system fonts as fallback.
Small labels on inner pages use the system monospace font inside `[ brackets ]`.

| Element | Size | Weight |
|---|---|---|
| Homepage H1 | `clamp(35px, 6.4vw, 78px)` | 600 |
| Inner page H1 | `clamp(44px, 7vw, 84px)` | 600 |
| Blog post H1 | `clamp(36px, 5.6vw, 64px)` | 600 |
| Homepage section H2 | `clamp(32px, 4.6vw, 54px)` to `clamp(36px, 5.4vw, 64px)` | 600 |
| Nav links | 14.5px | 500 |

Headlines use tight letter spacing (-0.035em to -0.045em).

## Layout

| Context | Max width |
|---|---|
| Homepage `.w`, inner page content, footer | 1160px |
| Blog post (text plus side list) | 1040px, text column 680px |
| Legal pages | 1040px, text 720px |
| Header | full width |

Side gutter everywhere: `clamp(20px, 5vw, 48px)`.

**Breakpoints:** 860px (header switches to menu button, homepage panels stop stacking),
820px (footer to two columns, 44px tap targets), 560px (homepage Streamline cards become
compact rows, tighter section padding), 520px (feature tiles tighten, still two per row).

## Buttons

Solid buttons turn hollow on hover, outline buttons fill. Every button has a border in its
base state so nothing shifts.

| Class | Where | Base |
|---|---|---|
| `.btn-d` / `.btn-l` | Homepage | `--ink` solid / white with `--gray-300` border, radius 12px |
| `.cta-primary` / `.cta-outline` | Inner pages | `--ink` solid / white with border, pill |
| `.nav-cta` | Header | White pill with border on desktop, solid `--ink` at 860px and below |

## Images

Content images are WebP with `width` and `height` set, and lazy-loaded below the fold.
See SPEED-LOG.md for the conversion commands.

## Rules learned the hard way

- `.reveal` hides content until it scrolls into view. Put it on small blocks, never on a tall
  wrapper, or phones show a long blank area. Keep the `<noscript>` fallback.
- Don't strip the `#section` from the address on load: inner pages link to `/#plans`.
- Text blocks sitting directly in `<main>` need their own side gutter on phones.
- A card needs `width: calc(100% - 2 * gutter)`. Padding only moves what's inside it.
- The logo's "T" is a `<polygon>`, so any recolour rule must include `polygon` as well as `path`.
- Testimonials: real quotes only, word for word and with permission.
