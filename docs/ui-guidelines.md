# UI & Accessibility Guidelines

## Visual Style (Stripe Careers Search Architecture)

- **Layout Shell**: Clean top architectural bar (`jobboard tracker` lockup, inline navigation in `#533afd`, account email + sign out, and rectangular `#533afd` CTA button) over a pure `#ffffff` canvas framed by `1px solid #e3e8ee` hairline dividers.
- **Two-Column Split Layout**: Left sticky `248px` search & filter rail (`Search` input + stacked `Filter by` selects) separated by a vertical `1px solid #e3e8ee` divider from the main data table.
- **Color & Tokens**:
  - Primary Ink: `#061b31` (`navy`), Secondary Slate: `#425466`, Muted Slate: `#697386`
  - Primary Accent: `#533afd` (hover `#442ee6`), subtle tint surface `#f6f9fc`
  - Sharp architectural corners (`4px` radius) and crisp `1px solid #e3e8ee` grid lines rather than heavy rounded shadows.
- **Typography**: `"Inter"` (`400;500;600;700`) with `-0.025em` display tracking and two-tone headlines (`#061b31` primary phrase + `#6b7c93` muted continuation).

## Semantic Structure & Navigation

- Use `<!DOCTYPE html>`, `<html lang="en">`, `<header>`, `<nav aria-label="Primary">`, `<main>`, and one visible `<h1>` per active view.
- Mark the active navigation item with `aria-current="page"`.
- Collapse header navigation into a native `popover="auto"` menu controlled by `popovertarget` only when the header row does not fit inline.

## Tables & Responsive Layout

- Render Applications (including both **Company Website** and **Job URL** columns), Companies, and HR Contacts as native semantic `<table>` elements with `<thead>`, `<tbody>`, and `<th scope="col">`.
- Wrap every scrollable table in `<div tabindex="0" role="region" aria-labelledby="..." class="table-wrapper">` with `container-type: inline-size`.
- Keep column headers sticky on desktop (`position: sticky; inset-block-start: 0`) and collapse into labeled stacked cards under `@container (width < 700px)`.

## Forms & Validation

- Wrap filter/search rails in `<search>`.
- Pair every control with an explicit `<label for="...">`.
- Use `:user-invalid` instead of raw `:invalid` so unedited fields do not show errors prematurely.
- Announce async updates via `role="status"` / `aria-live="polite"` toast messages, and use native `<dialog closedby="any">` with `.showModal()` for add/edit modals.

## Prototype Parity

- Match the exact Stripe architectural grid, color palette, `4px` sharp corners, left filter rail, table design, multi-HR selection/creation pattern, resume select/upload/URL switcher, and View Details status updater defined in `prototype/`.

## Mobile Parity & APK Download Attachment

- Every web UI change MUST be mirrored in the Android app under `android/` using matching tokens, labels, filter options, and API contracts.
- Whenever Android UI code changes, rebuild the installable APK (`cd android && .\gradlew.bat assembleDebug`), replace `apps/web/public/downloads/jobboard.apk` with `android/app/build/outputs/apk/debug/app-debug.apk`, and run `npm run build` so `/downloads/jobboard.apk` in the web UI account menu always serves the latest build.
