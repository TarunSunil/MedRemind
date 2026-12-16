# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who want to manage medication schedules and dose outcomes in a phone-friendly app. The supplied requirements establish adjustable text size and touch-friendly controls as accessibility needs.

## Product Purpose

MedReminder helps people schedule medication reminders, hear medicine names, and record whether a dose was taken, snoozed, skipped, or missed.

## Positioning

The app combines configurable schedules, spoken medicine names, call-style reminders, and an on-device dose history.

## Operating Context

The primary usage context is a phone browser or installed web app. Users add medication courses, respond to reminders, review history, and can export or restore their data.

## Capabilities and Constraints

- Preserve the existing Voice Lab, pronunciation controls, backup and restore, history, themes, reminder setup, and test call.
- Keep scheduling behavior, alarm engine behavior, and the IndexedDB schema unchanged.
- Medication and dose data are stored on-device in IndexedDB.
- Browser reminders may not ring while the page is suspended or closed; the app already explains this limitation.

## Brand Commitments

- Product name: MedReminder.
- Use a premium product-site language with cool silver pages, white surfaces, ink, and cobalt accent. Geist and Phosphor Light icons keep the interface clear and restrained.
- Keep the floating tab bar as the only glass surface. Light quality is the default; Full refraction is optional and governed by scroll performance. Simple look removes blur.
- Show the next dose prominently, with Today and medicines as divided lists. Keep forms and medicine actions in solid bottom sheets.

## Evidence on Hand

- Existing workflows and behavior are implemented in `src/App.tsx`, `src/engine.ts`, and `src/db.ts`.
- The approved Liquid Glass implementation guidance is in `glass-kit/AGENT_PROMPT.md` and `glass-kit/reference/DemoApp.jsx`.
- No customer testimonials, clinical claims, or marketing proof were supplied.

## Product Principles

- Make medication schedules and dose outcomes easy to scan.
- Keep reminder responses direct and accessible.
- Keep personal medication data on the user's device unless they export it.
- Preserve medication and alarm behavior during visual changes.

## Accessibility & Inclusion

- Provide selectable Large, Larger, and Largest text settings.
- Use touch targets at least 3.5rem tall and visible input labels.
- Respect reduced-motion, reduced-transparency, and high-contrast preferences.
