# MedReminder design system

## Product character

MedReminder is a calm, high-trust medication reminder for people who need schedules and dose outcomes to stay easy to see. The interface uses the restraint of a premium product site: generous space, clear sections, divided rows, one cobalt accent, and direct language. Accessibility takes priority over decoration.

## Tokens

| Token | Light | Dark |
| --- | --- | --- |
| Page | `#eceef2` | `#0a0c10` |
| Surface | `#ffffff` | `#141820` |
| Raised surface | `#f5f6f8` | `#1a1f29` |
| Ink | `#0d1117` | `#f2f4f7` |
| Muted ink | `#434b59` | `#a9b1bf` |
| Accent | `#1f46d4` | `#8aa6ff` |
| Missed | `#b3261e` | `#ff9b90` |
| Reminder backdrop | `#06080b` | `#06080b` |

Use Geist Variable, self-hosted from the Latin variable font. Use Phosphor React icons at Light weight. Times use tabular numerals. Large, Larger, and Largest use 125%, 150%, and 175% root sizing (20px, 24px, and 28px on the default browser base).

## Layout and surfaces

- The Medications view starts with a double-bezel next-reminder hero, then Today and Your medicines as divided lists.
- Medication entry and medicine actions use solid bottom sheets. History is grouped by day and reveals at most 100 rows at a time. Settings uses solid segmented choices and divided settings rows.
- The reminder view is near-black with a large time and three clear actions.
- The floating tab bar is the only glass surface. Light quality is the default and uses a single CSS blur. Full quality is an opt-in SVG refraction variant that drops to Light when scrolling misses the device frame budget. Simple look removes blur.
- Content cards, dialogs, and controls stay solid. The accent is cobalt; red is reserved for missed doses and destructive actions. Do not add teal, mint, purple, glow shadows, or mesh backgrounds.

## Motion and accessibility

Use transform and opacity for motion, with a calm easing curve and a short hero rise. Respect `prefers-reduced-motion` and Calm motion. Keep tap targets at least 3.5rem tall, labels visible, keyboard focus clear, contrast high, and text wrapping readable at 320px and at the Largest size. A status always includes a word and icon, never color alone.

## Data and assets

Medication courses and dose history stay in IndexedDB. Export and import use the versioned JSON backup. `public/fonts/geist-latin-wght-normal.woff2` is the self-hosted font. The PWA icons remain generated from `public/icon.svg`.
