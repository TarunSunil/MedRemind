# MedReminder design system

## Surface and use

MedReminder is an operate-first reminder tool used primarily on a phone. Keep schedules, dose status, and recovery actions easy to scan and reach; reminder actions must remain usable with assistive technology and touch.

## Visual language

Use the supplied MedReminder screens as the visual authority: a quiet clinical green on a pale neutral canvas, white or deep-green surfaces, fine borders, compact rounded controls, and plain system typography. Avoid decorative gradients, remote fonts, analytics, and imagery beyond the app icon.

| Token | Light | Dark |
| --- | --- | --- |
| Background | `#F6F8F7` | `#0E1513` |
| Surface | `#FFFFFF` | `#16201D` |
| Border | `#DCE4E1` | `#26332F` |
| Text | `#12201C` | `#E6EFEC` |
| Muted text | `#50635D` | `#A4B7B0` |
| Accent | `#0E7C6B` | `#3DBFA8` |
| Accent soft | `#D9EFEA` | `#17342E` |
| Call surface | `#101820` | `#101820` |

Use system sans-serif fonts with a normal 16px default. Settings offer Normal, Large, Larger, and Largest text sizes, and the saved user preference controls the scale. Controls and cards use a 12–15px radius, clear borders, and 44px minimum touch targets. Keyboard focus remains visible.

## Layout and interaction

- At phone widths, stack setup, medication entry, and the medication list; keep Medications, History, and Settings in a bottom navigation bar.
- At 900px and wider, place setup and entry beside the medication list and move the same navigation to the top.
- Keep the reminder call screen full-viewport, dark, and focused on Taken, Snooze, and Skip.
- Honor System, Light, and Dark themes, reduced motion, and the browser's native time picker.
- Keep medication records and dose history in IndexedDB. Export and import use a versioned JSON backup.

## Assets

`public/icon.svg` is the source bell mark. PWA PNGs, the Apple touch icon, and favicon are generated from it with `@vite-pwa/assets-generator`; no other raster imagery is used.
