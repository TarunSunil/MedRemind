# MedReminder design system

## Surface and use

MedReminder is an operate-first reminder tool used primarily on phones. People add medication courses, respond to reminders, review dose history, and manage their data locally. Keep medication details and recovery actions easy to scan and reach; preserve the existing scheduling, alarm, and IndexedDB behavior.

## Visual language

Use the approved Liquid Glass direction: glass is reserved for floating controls, including navigation, buttons, chips, switches, sheets, and call actions. Medication forms, cards, lists, and settings content stay solid and readable. Put glass over the app's soft multicolour backdrop or coloured content glows, never over another glass surface.

Tinted glass is the default for legibility; Settings also offers Clear. Chromium uses the React Bits refraction renderer, while Firefox and Safari use its frosted fallback. Simple look and system preferences for reduced transparency or increased contrast replace glass with solid surfaces.

| Token | Light | Dark |
| --- | --- | --- |
| Page background | `#E8F4F1` | `#06100E` |
| Content card | `#FFFFFF` | `#142320` |
| Main text | `#0B1A16` | `#F2FAF7` |
| Muted text | `#35504A` | `#BFD3CD` |
| Accent | `#0A6355` | `#4FD1B8` |
| Call backdrop | Vivid teal, blue, purple, and amber glow | Vivid teal, blue, purple, and amber glow |

Use system sans-serif fonts. The default Large setting uses a 20px root size; users can choose Larger or Largest. Keep body text at weight 500 or higher, line height at least 1.5, visible focus, and controls at least 3.5rem tall. Navigation labels may reduce at Larger and Largest to remain unbroken on narrow screens.

## Layout and interaction

- On phones and tablets, keep the same navigation in a floating bottom glass bar with a fading scroll edge; at desktop widths, place it in the header.
- Keep forms, medication lists, history, and settings in solid cards with dark-on-light or light-on-dark text and subtle colour glows.
- Present first-run permissions and sound setup in a native modal dialog, as a bottom sheet on phones and a centered sheet on desktop.
- Keep reminder calls full-viewport with a vivid moving backdrop, a large medication name, and glass Taken, Snooze, and Skip actions.
- Honor System, Light, and Dark themes, reduced motion, reduced transparency, high contrast, and the user's saved text and lens preferences.
- Keep medication records and dose history in IndexedDB. Export and import use a versioned JSON backup.

## Assets

`public/icon.svg` is the source bell mark. PWA PNGs, the Apple touch icon, and favicon are generated from it with `@vite-pwa/assets-generator`; no other raster imagery is used.
