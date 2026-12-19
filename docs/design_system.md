# Design system plan

Goal: a calm, clinical tool with a polished and refined look & feel. Small and consistent beats large: a few tokens, about a dozen primitives, used everywhere.

## Principles
- **Images viewer first, UI second.** The viewer is dark so images read well; the report and task list are clear and quiet, with warm tones to facilitate prolonged reading and writing without straining the eyes.
- **State is always visible**: report status, save state and warnings are never hidden in a menu.
- **Keyboard and screen reader friendly** by default: visible focus, labelled icon buttons, Radix for focus traps.
- **Tokens only.** No hex, no arbitrary Tailwind values (`w-[13px]`, `bg-[#...]`), no `!` overrides, no one-off components. If no token fits, name the nearest smaller and larger token and ask which to use.
- **Primitives only for controls.** Outside `ui/`, do not write raw `<button>`, `<input>`, `<textarea>`, `<select>` or `<label>`; use the primitive. `<div>`/`<span>` are for layout. The TipTap editor content is the only exception.

## Tokens (Tailwind 4 `@theme` in `apps/web/src/styles/theme.css`)

Naming: `role` plus an optional state suffix (`-hover`, `-subtle`). Components use only semantic tokens; raw hues exist only behind the status and priority tokens.

**Colour** (semantic names, values set once):

| Token | Use |
|---|---|
| `bg`, `surface`, `surface-muted`, `border` | Page, cards/panels, table header and hover, dividers |
| `text`, `text-muted`, `text-disabled` | Body, secondary labels, disabled controls |
| `primary`, `primary-hover`, `on-primary` | Main actions (Sign, Retry), links |
| `ring` | Focus outline (`focus-visible` only) |
| `status-unread` (blue), `status-draft` (amber), `status-signed` (green) | Status badges in the worklist and header |
| `danger`, `warning`, `success`, `info` (+ `-subtle` backgrounds) | Errors, laterality warnings, saved, toasts |
| `priority-stat` (red), `priority-urgent` (orange) | Priority tags |

**Dark viewer = scoped theme, not extra tokens.** The viewer panel and lightbox carry `data-theme="dark"`, which redefines `bg`, `surface`, `surface-muted`, `border`, `text` and `text-muted` in a small CSS block. Primitives inside it (IconButton, Tooltip, Badge) then work without dark variants. No app-wide dark mode.

All text/background pairs meet WCAG AA (4.5:1) in both scopes. Status is never shown by colour alone: badges always have a label, and the save indicator has an icon and text.

**Typography:** Lato served from origin, system UI font stack as fallback. Scale: `xs` 12 / `sm` 14 (tables, labels) / `md` 16 (default/base report text) / `lg` 18 / `xl` 20 (page title). Report text uses a comfortable 1.6 line height and a max line length of about 80 characters. Tabular numbers for dates and MRNs.

**Spacing and shape:** Tailwind's default 4 px scale only (do not change `--spacing`). Radius `sm` (inputs, badges) and `md` (cards, dialogs). One shadow for floating layers (dialog, toast, menus).

**Motion:** 150 ms ease-out for hover/focus/toast; disabled under `prefers-reduced-motion`. The "already in report" highlight is a short background fade.

## Primitives (`apps/web/src/ui/`)

Generated with the shadcn/ui CLI (Radix variant, lucide icons) and then owned and edited as our code. Add only the components listed here; map shadcn's CSS variables to the tokens above instead of keeping its default palette. Toasts use shadcn's Sonner component.

Conventions:
- Variants are declared with `cva` at the top of the file and typed with `VariantProps`; set `defaultVariants`. No boolean style props (`isBig`, `isRed`).
- Merge classes with `cn()`; the caller's `className` goes last and is for layout (margin, width, grid placement), not for restyling colour or size.
- Every primitive forwards `ref` and native props.
- Before using a primitive, read its file for the real variants; do not assume the shadcn docs or memory match our edited copy.

Pick by need:

| Need | Primitive | Main props / notes |
|---|---|---|
| Labelled action | `Button` | `variant`: `primary`, `secondary`, `ghost`, `danger`; `size`: `sm`, `md`; `loading` |
| Icon-only action | `IconButton` | Required `label` (used as `aria-label` + tooltip); same variants |
| Status or tag | `Badge` / `StatusBadge` | `StatusBadge status="unread|draft|signed"`; `Badge variant` for priority, "In report" |
| Text entry | `Input` | Caption field with optional character counter; `invalid` state |
| Confirmation or choice | `Dialog` | Sign confirmation, conflict, restore |
| Transient message | `toast` (Sonner) | "Key image removed · Undo", "Already in report", errors |
| Switch views | `Tabs` | Worklist filters, narrow-screen Images/Report |
| Hover hint | `Tooltip` | Icon buttons, "Saved 2 min ago" |
| Loading placeholder | `Skeleton` | Worklist rows, study page |
| Shortcut hint | `Kbd` | Inside tooltips |

## Composed components (`apps/web/src/components/`)

Built only from primitives and tokens; they add behaviour, not new visual styles.

| Component | Built from | Notes |
|---|---|---|
| `EmptyState` / `ErrorState` | icon + text + `Button` | Title, text, optional action (Retry) |
| `SaveIndicator` | icon + text + `Tooltip` | One look per autosave state; `aria-live="polite"` |
| `ConfirmDialog` | `Dialog` + `Button` | Shared by sign, conflict and delete confirmations |

Icons: `lucide-react`, 16 px in dense UI and 20 px in toolbars, always with a label.

## Key screens
- **Worklist:** page title, filter tabs with counts, a dense table (row height ~48 px), whole row clickable, STAT/urgent tags, skeleton/empty/error states.
- **Study:** sticky header (back, patient + study, StatusBadge, SaveIndicator, Sign). Left: dark viewer with a large image and a thumbnail strip ("In report" badge, Insert button). Right: toolbar, editor, laterality panel. Below 1024 px: Images/Report tabs and a thumbnail tray in the Report tab.
- **Key image figure:** thumbnail (max ~320 px wide), label, caption input, drag handle and ↑/↓/trash on hover and focus; selected state uses the `ring` outline.
- **Signed:** a success banner with signer and time; editing controls hidden, not just disabled.

## Check before done
`grep -rnE '\[#|-\[[0-9]+(px|rem)\]' apps/web/src --include=*.tsx` returns nothing outside `ui/`, and no raw controls appear outside `ui/`.

## Out of scope
Dark mode toggle, theming, a Storybook, visual-regression screenshots, a separate published UI package. The `ui/` folder is the design system.
