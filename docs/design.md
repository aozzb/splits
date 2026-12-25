# Splits: design system

A calm, black-and-white ledger. Inspired by Midday's restraint (warm greys, serif
display type, square corners) but with its own type and details. Every screen should
look like a well-kept account book, not a template.

Reference screens: `docs/design/groups.png`, `docs/design/group.png`,
`docs/design/add-expense.png`. When a screen has a reference image, match it.

## Principles

1. **Numbers are the hero.** The most important figure on a screen is the largest thing on it.
2. **Black and white first.** Colour means money direction and nothing else.
3. **Lines, not boxes.** Separate content with thin borders and dashed "receipt" rules,
   not cards and shadows.
4. **Square.** Corners are square everywhere except avatars and the small round account button.
5. **Quiet copy.** Short, specific, human. No marketing language.

## Colour tokens

Define these as CSS variables and expose them as Tailwind colours. Components use token
names only, never raw hex.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#FFFFFF` | `#121212` | Page background |
| `ink` | `#121212` | `#F2F0EB` | Main text, primary buttons, active states, focus rings |
| `ink-muted` | `#5E5E5E` | `#A8A59E` | Secondary text, labels, captions (passes 4.5:1 in both) |
| `ink-faint` | `#8A8A8A` | `#75726C` | Excluded or disabled items only (never for body text) |
| `ink-disabled` | `#6B6B6B` | `#98958E` | Text on a disabled primary button only |
| `line` | `#E4E2DC` | `#2E2D2A` | Section borders, header and list dividers |
| `line-subtle` | `#EEECE7` | `#232220` | Dividers between rows inside a section |
| `line-strong` | `#D6D3CC` | `#45433F` | Input borders, secondary button borders |
| `line-dashed` | `#CFCBC3` | `#4D4B46` | Dashed receipt rules (totals, summary splits) |
| `surface-muted` | `#E9E6E0` | `#2B2A27` | Avatar backgrounds, disabled primary button |
| `surface-hover` | `#F4F2EE` | `#1C1B19` | Row hover background |
| `positive` | `#2E6A4E` | `#7FC4A0` | "You're owed" / "gets back" amounts only |
| `negative` | `#A8432B` | `#E88A70` | "You owe" / "owes" amounts and validation errors only |

Rules: no gradients, no brand accent colour, no tinted backgrounds. Green and red never
appear on anything except amounts and the split-form status line.

Dark mode is chosen with the theme button and starts off. Only the token values change: the same rules,
type and layout apply, and main buttons become light with dark text. A component never checks which mode
it is in. A new token needs both values.

## Typography

Load with `next/font/google`.

| Role | Font | Size / weight | Notes |
|---|---|---|---|
| Wordmark | Instrument Serif | 24 / 400 | "Splits" in the top bar |
| Display amount | Instrument Serif | 52 / 400, line-height 1.05, letter-spacing −0.5px | Home overall balance |
| Amount input | Instrument Serif | 44 / 400 | Add expense amount |
| Page title | Instrument Serif | 40 / 400 | Group name |
| Body | Instrument Sans | 15–16 / 400–500 | Row titles 16/500, body 15 |
| Small | Instrument Sans | 13 / 400 | Meta lines, labels |
| Caption | Instrument Sans | 12 / 400 | Under-amount labels ("you're owed") |
| Section label | Instrument Sans | 13 / 600, uppercase, letter-spacing 0.06em | "GROUPS", "SETTLE UP" |
| Amounts in lists | IBM Plex Mono | 15 / 500 | All money in rows, right-aligned |
| Ledger meta | IBM Plex Mono | 12 / 400 | "NET ₹0.00", "Assigned ₹2,250.00 of ₹2,400.00" |

Instrument Serif has no "₹", so large amounts take that one character from Source Serif 4.

Use at most two weights per screen besides 400. All number columns use
`font-variant-numeric: tabular-nums`.

## Spacing and layout

- Scale: 4, 8, 12, 16, 20, 24, 28 px. Nothing in between.
- Page side padding: 20px. Top bar: 18px vertical padding with a bottom `line` border.
- List rows: 14–16px vertical padding, full-bleed bottom border (`line`, or `line-subtle` inside a section).
- Sections are separated by a `line` border, not by gaps or cards.
- Primary action sits at the bottom of the screen with 16px top / 28px bottom padding.
- Phone first (390px wide); on desktop, centre a single column with `max-width: 480px`
  and the same layout. No sidebar.

## Radius and elevation

- `border-radius: 0` on buttons, inputs, selects, segmented controls, menus and dialogs.
- `border-radius: 999px` only on avatars and the account button.
- No shadows anywhere. Dialogs and menus get a 1px `ink` border instead.

## Components

**Primary button.** 48px tall, full width, `ink` background, white 15/500 text, optional
16px stroke icon (1.6px stroke) with 8px gap. Disabled: `surface-muted` background,
`ink-disabled` text, `not-allowed` cursor.

**Secondary button.** 44px tall, white background, 1px `line-strong` border, `ink` 14/400 text.

**Outline action** (e.g. "Record"). 44px tall, 16px horizontal padding, 1px `ink` border,
13/500 text.

**Text input / select.** 44px tall, 1px `line-strong` border, 12px horizontal padding,
16px text, square. Label above in 13px `ink-muted` with 6px gap. Focus: 2px `ink` outline
inset (`outline-offset: -2px`). Text inside fields is 16px, because iPhones zoom in on anything
smaller.

**Segmented control** (split method). 40px tall, 1px `ink` outer border, equal-width
cells divided by 1px `ink` lines. Active cell: `ink` background, white text. Inactive:
white background, `ink` text. 13/500.

**Tabs.** 44px tall text buttons, 24px apart. Active: `ink` 500 with a 2px `ink` bottom
border. Inactive: `ink-muted`. Whole tab bar has a bottom `line` border.

**Avatar.** Circle with initials (11px, 600). 28px in stacks (overlap −8px with a 2px
white ring), 30–32px in rows. Current user: `ink` background, white text. Others:
`surface-muted` background, `ink` text.

**Balance row.** Avatar + name (15/500) + caption ("gets back" / "owes") on the left; signed
amount in mono, coloured by direction, on the right.

**Activity row.** Sentence in 15/400 ("Asha edited Dinner"), then detail and time in 13px
`ink-muted`, all left-aligned. An edit lists each change as label left, old value (`ink-muted`) →
new value (`ink`) right, in 13px. Amounts here are part of the text: no mono, green or red. "Undo"
is an outline action below a deletion. No avatars or icons.

**Receipt total.** A dashed `line-dashed` top border, then mono 12px `ink-muted` text,
e.g. `NET ₹0.00` with label left and value right.

**Split status line.** Under the member rows, after a dashed rule: status in mono 14/500
(`negative` for "₹150.00 left to assign" / "₹50.00 over", `positive` for "Adds up ✓"), then
the assigned total in mono 12px `ink-muted` on the next line.

**Loading line.** A 2px `ink` line that grows across the top of the screen while the next page
loads. It waits 150ms, so quick pages show nothing. Still, not growing, with reduced motion.

**Demo notice.** One 13px `ink-muted` line under the top bar, with a bottom `line` border. Shown on
the home page and every group tab, to demo visitors only.

**Theme button.** A 44px icon button at the right of the top bar, before the account button or action.
Shows a moon in light mode and a sun in dark mode, in `ink`. On a press, the icon turns and the page
fades, both over 400ms. With reduced motion, it changes at once. Not on screens with a close button.

**Icons.** Simple inline stroke SVGs, 16px, 1.6px stroke, `currentColor`. Only where they
add meaning (back, close, add, theme). No icon libraries with filled styles, no icons in circles.

## Money display

- Format with `Intl.NumberFormat('en-IN')` so large numbers group the Indian way:
  `₹1,23,456.50`.
- Always two decimals. "₹" directly before the digits, no space.
- Balances show a sign: `+₹2,450.00` and `−₹800.00` (use the real minus sign U+2212, not a hyphen).
- Settled is `₹0.00` in `ink-muted` with the caption "settled up".
- Amounts are always right-aligned in lists.

## Copy

- Sentence case everywhere except section labels.
- Settle up says "These payments clear every balance.", not "the fewest payments" as in
  `group.png`: the method does not always find the fewest.
- Plain words: "You owe", "Gets back", "Record", "Settle up", "Add expense".
- Empty states say what to do next: "No expenses yet. Add the first one."
- Errors say what happened and what to do: "Someone else edited this expense. Showing
  the latest version." Never "Something went wrong."
- No exclamation marks, no emoji.

## Banned

- Gradients, gradient text, glows, glassmorphism, blur
- Shadows on cards or buttons; cards in general
- Rounded corners other than avatars and the account button
- Emoji as icons or decoration; ✨ anywhere
- Icons inside coloured circles
- Purple, indigo or any brand accent colour
- Centred hero sections and three-feature-card layouts
- Inter, Geist or default shadcn/ui styling left as-is (shadcn/Radix are fine for behaviour
  if fully restyled with these tokens)
- Marketing copy ("Effortlessly manage your finances")

## Accessibility

- Touch targets at least 44px.
- Text contrast at least 4.5:1 (all tokens above pass on white except `ink-faint`, which is
  only for excluded/disabled items).
- Real `<button>`, `<a>`, `<label>` and `<input>` elements; `aria-label` on icon-only buttons.
- Colour is never the only signal: amounts also carry a sign and a caption.
