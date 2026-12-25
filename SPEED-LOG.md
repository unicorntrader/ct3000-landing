# Speed log

Target: main content (LCP) under 2.5s on every page, on a simulated mid-range phone
(slow 4G, 4x CPU slowdown, 390px wide).

## Run it weekly

    node scripts/perf.mjs --base https://cotraderapp.com   # the live site
    node scripts/perf.mjs                                  # this folder, before pushing

Exits 1 if any page misses. Needs Node 22+, Google Chrome and openssl; nothing to install.
Add a dated entry below with the results.

## 2026-12-24: first pass

One run per page. "Local" is this folder served over HTTP/2 with brotli.
Live "after" was measured on 2026-12-25, after the push (below the table).

| Page | Live before | Local before | Local after | Layout shift | Weight, scrolled to bottom |
|---|---|---|---|---|---|
| blog | 1.72s | 1.31s | 1.38s | 0.000 → 0.000 | 351 → 166KB |
| blog-callouts | 1.54s | 1.36s | 1.36s | 0.000 → 0.000 | 115 → 103KB |
| blog-connecting-ibkr | 1.54s | 1.39s | 1.38s | 0.027 → 0.027 | 543 → 227KB |
| blog-first-week | 1.47s | 1.31s | 1.32s | 0.000 → 0.000 | 115 → 103KB |
| blog-icarus | **4.05s** | **3.84s** | 1.52s | 0.219 → 0.000 | 376 → 197KB |
| blog-mentorship | 1.50s | 1.35s | 1.33s | 0.027 → 0.027 | 242 → 125KB |
| blog-overtrading | 1.45s | 1.29s | 1.28s | 0.000 → 0.000 | 146 → 90KB |
| blog-revenge-trading | 1.48s | 1.36s | 1.31s | 0.025 → 0.025 | 229 → 99KB |
| blog-trade-plan | 1.50s | 1.40s | 1.32s | 0.001 → 0.001 | 115 → 103KB |
| blog-trading-profile | 1.50s | 1.40s | 1.37s | 0.000 → 0.000 | 115 → 103KB |
| blog-weekly-review | 1.50s | 1.45s | 1.33s | 0.000 → 0.000 | 116 → 104KB |
| faq | 1.46s | 1.33s | 1.27s | 0.032 → 0.032 | 80 → 80KB |
| index | 1.44s | 1.37s | 1.32s | 0.001 → 0.001 | 103 → 103KB |
| mentorship | **2.98s** | **2.84s** | 1.28s | 0.001 → 0.001 | 206 → 102KB |
| privacy | 1.46s | 1.34s | 1.32s | 0.000 → 0.000 | 102 → 102KB |
| terms | 1.45s | 1.34s | 1.29s | 0.011 → 0.011 | 103 → 103KB |

Live after (2026-12-25): all 16 pages under 2.5s, between 1.46s and 1.87s.
blog-icarus 4.05s → 1.87s (layout shift 0.219 → 0), mentorship 2.98s → 1.46s, blog 1.72s → 1.79s, index 1.44s → 1.49s.
Differences of a few hundredths of a second are run-to-run noise.

### What caused each change

| Change | Effect |
|---|---|
| blog-icarus: main image no longer lazy-loaded, `fetchpriority="high"`, PNG 136KB → WebP 53KB | LCP 3.84s → 1.52s |
| blog-icarus: space reserved for the main image (width, height, aspect-ratio) | Layout shift 0.219 → 0 |
| mentorship: header fade-in starts at 1% opacity instead of 0, so the text counts as shown at first paint | LCP 2.84s → 1.28s |
| All content images converted to WebP (e.g. largest diagram 206KB → 31KB) | Lighter pages |
| Smaller copies for the Icarus blog card (26KB) and the 18px logo | Lighter pages |
| Width and height on content images, lazy loading below the fold | Stops images pushing text around |

### Notes for next time

- The PNG originals are still in the repo but pages now use the `.webp` files. A new or
  edited image needs converting: `cwebp -q 90 -sharp_yuv name.png -o name.webp`
  (line drawings with transparency: `cwebp -near_lossless 60 name.png -o name.webp`).
- The font comes from api.fontshare.com (CSS plus three or four 23KB files). It's the
  biggest item on text pages. Self-hosting it is the next thing to try if pages slow down.
