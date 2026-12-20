<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Ledgerline

A personal/household finance workspace (Jakarta persona, IDR-first) with a full RBAC
admin surface. Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4.

---

## 1. The design is the specification

`Ledgerline/` holds the exported Claude Design canvas. **It is the source of truth for
every pixel.** Never invent a color, radius, spacing value, label, or number — read it
out of these files:

| File | What to take from it |
| --- | --- |
| `Ledgerline/Finance App.dc.html` | The whole app. Lines 15–126 are the theme override + SHAPE CONTRACT; lines 172–1490 are the 17 screens' markup; lines 1491–2238 are the fixture data and every computed label. |
| `Ledgerline/_ds/modernist-*/styles.css` | Base design-system component layer: `.btn`, `.input`, `.field`, `.radio`, `.seg`, `.tag`, `.table`, `.card`, focus rings, disabled states. |
| `Ledgerline/_ds/modernist-*/readme.md` | Intent behind the system, interaction-state rules, do / don't. |
| `Ledgerline/uploads/*.png` | Reference screenshots of the admin app the RBAC screens were modelled on. Context only — the `.dc.html` already absorbed them. |

**The artboard overrides the design system.** `styles.css` describes Modernist (Archivo,
light ground, 0px radius). The artboard's inline `<style>` block replaces the font, the
ground, and every radius. When the two disagree, **the artboard wins**.

### Reading the artboard

It is a template dialect, not runnable HTML:

- `{{ expr }}` — a value from `renderVals()` / `accessVals()` at the bottom of the file.
- `<sc-if value="{{ x }}">` — conditional. `hint-placeholder-*` attributes are editor
  hints; ignore them.
- `<sc-for list="{{ xs }}" as="x">` — a loop.
- `<svg><use href="#i-name"></use></svg>` — a sprite icon (symbols at lines 128–170).

The `<script type="text/x-dc">` block is a real, readable React-ish class. Port its
`const` fixtures verbatim into `lib/data/` and its derived-value expressions into the
matching server function. Do not round its numbers or reword its copy.

---

## 2. Design tokens

Declared once in `app/globals.css`, then mapped into Tailwind with `@theme inline` so
utilities stay theme-reactive. **Never hard-code a hex, a font name, or a shadow.**

Dark is the default; light is `html[data-theme="light"]`.

| Token | Dark | Light | Utility |
| --- | --- | --- | --- |
| `--color-bg` | `#121526` | `#f5f6fb` | `bg-bg` |
| `--color-surface` | `#1a1e33` | `#ffffff` | `bg-surface` |
| `--color-text` | `#e4e8f7` | `#171a2b` | `text-text` |
| `--color-divider` | text 10% | text 10% | `border-divider` |
| `--panel` | `#161a2d` | `#eef0f8` | `bg-panel` |
| `--rail` | `#14182a` | `#ffffff` | `bg-rail` |
| `--muted` | `#8e97b8` | `#666e8c` | `text-muted` |
| `--income` | `#7ddba0` | `#147d4d` | `text-income` |
| `--expense` | `#f2849b` | `#cf3d5e` | `text-expense` |
| `--warn` | `#e8c987` | `#9a6b12` | `text-warn` |
| `--color-accent` | `#8c9eff` | `#4a56d6` | `text-accent` |
| `--color-on-accent` | `#121526` | `#ffffff` | `text-on-accent` |

**The theme departs from the artboard on purpose.** The canvas is a neutral black with
one red accent, `#ec3013`, and a ramp of greys; this is a navy ground with a periwinkle
accent and a pastel ramp of seven distinct hues. The artboard is still the source for
every shape, spacing value, label and number — only the colour tokens above are ours.

**A primary or selected control is the accent's glass, never a slab of it** —
`.btn-primary`, a checked `.seg-opt`, a range end in the calendar, a ticked `.perm-cell`,
the current page: a tinted body (`--accent-glass-bg`), an edge of the accent and
`--accent-glass-fg` ink. `.accent-glass` is the same recipe for a one-off. The only
solid accent left is the L of the logo tile.

The accent is now per-theme, and **nothing on it is ever a literal `#fff`**: a pastel
accent is too light to carry white in dark, so whatever sits on a solid accent reads
`--color-on-accent` (7.28:1 dark, 5.84:1 light). That also retires the two costs the red
carried — white on it measured 4.20:1, and it sat 2° of hue from `--expense`, so brand
emphasis and "money out" read as one colour.

Chart ramp `--c1` … `--c7` (rose, sand, teal, green, blue, purple, peach) —
dark: `#e28aab #dcc594 #6cc3d8 #86cf96 #6f9fe6 #a88ae0 #e9a585`;
light: `#d9648f #c9a75a #3fa5bf #55b06c #5a82d8 #8d68d0 #e08a63`.
Every chart mark is a hairline of its own colour around a translucent body: `.glass-fill`
on a bar, a track fill or a share, `.glass-slice` on the donut's paths. `<ProgressTrack>`
and `<StackedBar>` already carry it; a hand-drawn bar must add it. The colour swatches
wear it too — `<LegendItem>`, the donut's key, a category's dot, the tiles of
`<ColorChoiceField>` — so a key looks like the mark it names.
Category → ramp step is **stored on the category**, never counted from its position —
see the sixth departure. The template hands its six spending rows `c1`–`c6` and its
four earning rows `c1`–`c4`; only the artboard fixture (`RAMP_BY_CATEGORY_LABEL`) still
maps the seven names positionally, for the preview screens.

Shadows `--shadow-sm/md/lg` are per-theme. Type is **Plus Jakarta Sans** 400/500/600/700
for both heading and body, loaded via `next/font/google`. Headings are weight 600 with
`letter-spacing:-.02em`, never 700+.

---

## 3. The shape contract

Copied from the artboard (lines ~96–108). Every surface in the app is one of these.
Reuse the primitive in `components/ui/` — do not re-derive the numbers inline.

| Shape | Rule | Primitive |
| --- | --- | --- |
| Panel | 1px divider · radius 16 · `shadow-md` · `bg-surface` | `<Panel>` |
| InsetBlock | 1px divider · radius 12 · `bg-panel`, inside a Panel | `<InsetBlock>` |
| IconTile | 34×34 (32 in dense rows) · 1px divider · radius 10 | `<IconTile>` |
| IconChoice | the same tile as a radio · accent when checked | `<IconChoiceField>` |
| Control | height 38 · radius 12 · `bg-panel` — `.btn`, `.input`, `.seg` share it | `.btn` / `.input` / `.seg` |
| Checkbox | 22×22 · radius 6 · 1.5px border | `<PermissionCheckbox>` |
| Switch | 34×20 track · radius 99 · 14px knob · accent glass when on | `<ToggleRow>` / `.switch` |
| Select | a Control with its own chevron (two gradient half-squares, muted ink) | `select.input` |
| Tag | pill (radius 99) · padding 4/11 | `.tag` |
| Track | radius 99, fill radius 99 | `<ProgressTrack>` |
| Overlay | slide-over / dropdown · radius 20 · `shadow-lg` | `<SlideOver>` / popover |
| PhoneFrame | radius 20 · `shadow-lg` | `<PhoneFrame>` |
| Rhythm | panel inset `--pad-panel` · header row 19 · body row 14 · gaps 16/24 | `.panel-pad` |

Above those sit the compositions — the arrangements that came up on four screens or
more. Reach for one of these before writing the markup again:

| Composition | Where it repeats | Component |
| --- | --- | --- |
| Padded card: title, meta line, column of fields | budgets, wallets, goals, recurring, shared, reminders, settings, insights | `<SectionPanel>` |
| "Nothing matched" / "the API failed" line in a table | users, roles, audit, transactions | `<PanelNotice>` / `<EmptyState>` |
| Label · `spent / limit` · track | dashboard, shared | `<MeterRow>` |
| Swatch · name, and the row of them | dashboard, insights, shared | `<LegendItem>` / `<LegendList>` |
| One track divided into shares | shared | `<StackedBar>` |
| The same, with a key that lights its part on hover | dashboard, budgets, wallets | `<ShareStrip>` |
| A headline figure whose digits roll | dashboard, budgets, goals, wallets | `<RollingFigure>` |
| How far along one target is | goals | `<ProgressRing>` |
| The card and band that read out a chart's column | dashboard, insights | `<ChartTooltip>` / `<ColumnBand>` |
| Two-up form fields that stack when halved | wallets, goals, settings | `<FieldGrid>` |
| Clear-every-filter link | transactions, audit | `<FilterReset>` |

Three rules that keep those consistent, all enforced in the primitives:

- **An on/off setting is a `.switch`, never the round `.dot`.** The dot is a radio — it
  says "one of these" — and unchecked it was a 10% ring nobody could find.
- **A row's remove button is `btn btn-icon btn-remove`**: muted at rest, expense-tinted
  only under the pointer. Where a row may not be removed (a built-in role), the same
  square is drawn disabled with the reason as its title, so the action column stays one
  column.
- **A select never sets its own right padding** (`px-*`): the chevron lives there. Use
  `pl-*` to change the left inset.
- **A button that acts on one row or card is `btn btn-icon btn-row`** — a 30px muted
  square with an icon and an `aria-label` (pencil to edit), never a text "Edit" button.
  Add `btn-remove` for a delete.
- **Adding is a sheet, never an inline form.** Every editable list opens the same
  `<SlideOver>` for new and existing records. A card grid (wallets, budgets, goals) ends
  with a dashed `.add-tile`; a table (categories, recurring) carries a primary **New**
  button in its `<PanelHeader>`. When nothing can be added yet, the tile or button links
  to the screen that unblocks it instead.
- **A date is `<DateField>`, a figure with a currency is `<MoneyField>`.** Never a bare
  `type="date"` input (the OS picker ignores the theme) or a hand-rolled prefix box
  (it had no hover and no focus ring).

`<PanelHeader>` and `<SectionPanel>` centre their action on a lone title and top-align it
under a title + meta line. `<SplitGrid align="stretch">` is for two peers that should
share a bottom edge (the dashboard's paired widgets, the two on insights); the default
`start` is for a form beside a list. Peers also share a header — both `<PanelHeader>` with
a title and a meta line — and, where they have one, a `.panel-foot`, so every rule runs
straight across the pair.

Typography inside panels, from the artboard: panel title 16.5px/600/`-.015em`; kicker
10.5px uppercase `.12em` muted 600; stat value 24.5px/600/`-.03em`; row primary 13.5px;
row secondary 11.5px muted. Every money figure carries `tabular-nums`.

### Rhythm: horizontal is one token, vertical varies

Inside a panel, **every** header, column head and body row is inset by `--pad-panel` on
both sides — that is what makes a column head line up with the rows under it.
`.panel-head`, `.panel-row`, `.panel-row-dense`, `.column-head`, `.column-head-access`
and the two loose-block classes `.panel-pad` / `.panel-pad-x` all read it, so they step
together and can never drift apart.

It is a token rather than the artboard's flat 24px because 24px on each side of a 360px
phone spends 48 of its pixels on nothing. Both insets step down with the viewport, and
`--header-h` follows, because the header sheds a row of chrome at the same widths:

| | `--pad-screen` | `--pad-panel` | `--header-h` |
| --- | --- | --- | --- |
| ≥ 64rem | 28px | 24px | 73px |
| < 64rem | 20px | 20px | 69px |
| < 40rem | 16px | 16px | 59px |

Those are Tailwind's own `lg` and `sm`, so a `lg:` or `sm:` utility flips on exactly the
same frame the tokens do. **Never write `px-6` or `p-6` on a panel** — use `.panel-pad`
/ `.panel-pad-x`, or the primitive that already carries them.

Only the vertical step changes between screens, so override it with a `py-*` utility
rather than inventing another class (Tailwind's utility layer is emitted after the
components layer, so it wins):

| Screen | Column head | Row |
| --- | --- | --- |
| Users, audit | `.column-head-access` (13px, panel fill, `.1em`) | `.panel-row py-3` (12px) |
| Roles | `.column-head-access` | `.panel-row` (14px) |
| Transactions | `.column-head` (15px, page ground, `.12em`) | `.panel-row` (14px) |
| Recurring, insights ranking | `.column-head` | `.panel-row-dense` (15px) |
| Reminders (bills, alerts) | — | `.panel-row py-4` (16px) |
| Shared members | — | `.panel-row py-[17px]` (17px) |

Stat cards come in the artboard's three sizes — `<StatCard size="compact | regular |
large">`. Transactions is compact (15/18, 20px value); recurring is regular (19/22, 24px);
users and audit are large (19/22, 24.5px).

### Two deliberate departures from the artboard

The canvas was drawn at one width, which hid two alignment bugs. Both are fixed here,
and both must stay fixed:

1. **One gutter for the whole screen.** The artboard insets its header by 20px and its
   content by 28px, so the page title sits 8px left of the first card. `<AppScreen>`
   gives the header and the content the same `.screen-gutter` (28px) and the same
   nesting, so they align to the pixel.
2. **Content is centred, not left-pinned.** The artboard caps each screen
   (1200 / 1240 / 1340) but never centres it, so every pixel of leftover space piles up
   on the right — at 1920 that is 434px on the right against 0 on the left. The cap now
   lives in `--screen-max`, and both the header bar and `<ScreenStack>` centre within it.
   It is **one width for every screen**, `SCREEN_MAX` (1280) in `<AppScreen>`: three
   caps made the header's search, bell and Add button jump sideways on every change of
   screen. Do not reintroduce a per-screen width.

`main` no longer scrolls; from `lg` the column around it does. That keeps the sticky header
and the content in one box so a scrollbar cannot shift one edge and not the other. **Below
`lg` the document scrolls instead**, so a phone can fold its address bar away.

### The third departure: the canvas has no narrow width

The artboard is one desktop frame, so nothing in it says what a phone gets. These rules
fill that in, and every new screen must hold them:

- **The rail undocks below `lg`.** Docked, it costs a 390px phone between 62 and 208px of
  a 390px screen. Below `lg` `.nav-rail` goes `position: fixed` and slides in over the
  content, driven by `data-nav` on the shell exactly as the docked width is driven by
  `data-rail`. Closed, it is `visibility: hidden`, which is what keeps it out of the tab
  order. `<NavDrawer>` owns the button, the scrim, Escape, and closing on navigation.
- **The header drops chrome, it does not wrap into three rows.** Each piece leaves at the
  width where it stops earning its place — currency tag at `xl`, global search at `md`,
  the add-transaction *label* (not the button), the subtitle and the theme toggle (it is in
  Settings too) at `sm` — so what is left holds one row at 360px. `<AppHeader>` is the only place that decides this.
- **A fixed-column table folds; it does not scroll sideways.** Transactions and recurring
  drop to `icon · name · amount` under `md` and fold the other columns into the meta line
  under the name. Recurring folds on its panel's width (`@container` + `@2xl:`), not the
  viewport's, so the same rule holds wherever the panel is placed. The access tables keep
  `<TableScroll>` from `md` up; under it users, roles and audit fold into a card per row, and
  the permission matrix puts each menu's name over its own captioned ticks.
- **Stat cards go two abreast under `sm`**, an odd one out taking a whole row. `.stat-figure`
  is sized by the length of its own figure, so an amount shrinks and is never cut.
- **A filter bar is a `.filter-bar`**: under `sm` its selects pair up and whatever wears
  `.filter-wide` takes a line.
- **A panel header's action drops under the title** rather than squeeze it below 9.5rem.
- **Every `minmax()` floor is `min(100%, Npx)`.** A bare `minmax(316px, 1fr)` cannot go
  under 316px, so on a 320px phone it pushes the whole page sideways. `<CardGrid>`,
  `<SplitGrid>`, `<FieldGrid>` and `<StatGrid>` all do this for you.
- **An overlay is capped against the viewport, not just its trigger** — `w-[min(320px,
  calc(100vw-2rem))]`. That covers the notification popover, the export popover and the
  date-range grid.
- **Sticky is a two-column idea.** `lg:sticky` only, or a stacked phone gets a panel that
  pins itself over the list it belongs beside.

### The fourth departure: nothing syncs with a bank

The artboard draws Ledgerline as an app wired into BCA, GoPay and Wise — "Synced 12
minutes ago" under a balance, a **Connected institutions** panel, a "Reconnect" tag.
None of that is reachable: BCA's production API wants a corporate agreement, and every
aggregator that covers Indonesian banks is paid B2B. **Ledgerline is manual entry**, and
the screens have to say so rather than imply a connection that is not there.

So on `/wallets`: the integrations panel is gone (with the `Integration` type and
`getIntegrations` behind it), and the sync line is now `Updated {formatSince(...)}` —
how stale a figure is has to be stated when nothing refreshes it for you. Its slot in
the `SplitGrid` holds **Balance summary** instead: money held, a `ShareStrip` of each
wallet's share, and — below it — card debt and any non-base currency as their own lines.
That split is not decoration. With no exchange rate to hand, one figure covering an IDR
account, a USD account and a credit card would be a guess, so `BASE_CURRENCY` states the
total and everything it cannot honestly absorb sits under the bar.

A wallet is stored as data, not as the sentences the artboard printed: `kind` +
`reference` compose the meta line, `creditLimit` + `dueDay` compose a card's, and
`balance` is a number in the wallet's own currency (negative on a card is money owed).
`formatMoney` / `formatBalance` in `lib/format.ts` handle the non-rupiah currencies.

**Manual entry is where a balance starts, not where it stays.** A typed balance that
never moves is a second set of books: you record spending the app can see and the
wallet card keeps quoting a figure that ignores it. So the backend answers with two
numbers — `balance`, the figure its owner stated, and `current_balance`, that figure
plus every transaction filed against the wallet since. The cards, the shares, the
headline and a card's free limit all print the running one; the balance *field* in the
editor keeps the stated one, because filling it with the running figure would make
opening the sheet and saving a silent reconciliation. `wallets.balance_updated_at` is
what separates them: only rows dated after it count, since the figure given for that
moment already contains everything before it. Restating the balance moves that line
forward, which is the whole of what reconciling means here.

Two consequences on this screen. A wallet nothing has touched since it was stated still
reads `Updated {formatSince(...)}`; one that has moved reads `From Rp100.000 stated 7
days ago`, because the headline is then a figure nobody typed and the line has to say
where it came from. And any wallet can now go negative, not just a card — so the
summary keeps **Owed on cards** for cards alone and gives an overdrawn bank account or
e-wallet its own **Overdrawn** line. Folding the two together would call being short on
a bank account a credit-card debt.

### The fifth departure: one wallet form, and the screen reordered around it

Because nothing refreshes a balance, editing one has to be reachable — and the
artboard has no edit affordance at all. Every card now carries a pencil, and
both it and the dashed card at the end of the grid open the same
`<WalletEditorProvider>` slide-over: name, kind, icon, currency, reference, balance,
`includeInTotal`, plus `creditLimit` + `dueDay` when the kind is `card`. It opens
saying how stale the figure is, and posts to `saveWalletAction` — one
`<form action>` over `POST /wallets` or `PATCH /wallets/{id}`, closing on the
toast the action hands back.

Every input on it is named for the backend's own json tag — `type`, not `kind`;
`credit_limit`, not `creditLimit` — from `WALLET_FIELD` in `lib/wallet-fields.ts`.
That is what lets a rejected save land on the field that caused it: the API keys
its `errors` array by the tag, and `failureState` keys its map by the input's
`name`, with no translation table in between to fall out of date.

Two figures are read before the call, because the backend cannot phrase their
failure better than the sheet can: `parseFigure` in `lib/format.ts` is the
inverse of `formatFigure` — it drops the grouping dots and, on a currency quoted
with cents, reads a comma as the decimal point, because that is exactly how the
field printed the figure being typed over. It answers `null` rather than 0: a
balance that could not be read must stop the save, never quietly zero the card.

`reference` is the one field whose meaning follows the type, so the editor asks
for it by name — account number, registered number, card number — from
`REFERENCE_HINT` in `lib/wallet-fields.ts`. **Cash maps to `null` there, and the
field is replaced by a line saying so**: cash has no number behind it, which is
exactly why `walletMeta` prints `CASH_META` for it. That table lives outside
`lib/data/` because the editor re-reads it on every change of the Type select,
and a client component may never import `lib/data/`.

Two more things fell out of that, and both must stay:

1. **The artboard's inline "Add wallet" panel is gone.** It sat directly under
   the dashed card that linked to it, so the link scrolled the page a few pixels
   and nothing appeared to happen. Worse, it carried fewer fields than the
   editor — no reference, no credit limit — so a card could not be created
   whole. Add and edit are one form for that reason; splitting them is what let
   them drift apart in the first place.
2. **Balance summary leads the screen** as a full-width panel above the grid,
   rather than sharing a `SplitGrid` row with the panel that was deleted. Inside
   it, `MoneyHeld` (stat + the card-debt and non-base-currency lines) and
   the `ShareStrip` (bar + key) are the two halves of a `SplitGrid`
   that collapses to one column on a phone. Read top-down the legend now names
   the very cards printed under it.

The replacement for syncing, when it comes, is **CSV import** of an m-BCA or Livin'
e-statement — free, and nobody's permission is needed. It belongs to transactions, not
here.

### The departure in light: every screen has a hue

The owner asked for screens that do not all look alike. `lib/hue.ts` gives each page a
step of the chart ramp, and `<AppScreen page="…">` sets it as `--hue` on the header and
the screen; a rail link sets its own from its path. It lights the aura
(`<ScreenAura>`), the rail icon, the hover glow, `.stat-wash`, `.stat-lead` and the
empty mark. A new page needs an entry there. **The hue says where you are, never what a
figure means**: income, expense and warning keep their own tones, and a budget's track is
never painted in its category's colour. No new colour is introduced.

### The sixth departure: a category is a record, not a hard-coded key

The artboard's `CATS` map is eight fixed keys, and the whole app used to lean on the
count: `CategoryKey` was a union, the seven-step ramp was handed out by position, and
the icon map was exhaustive over it. The backend keeps categories in a table, so the
list is something people change — and the moment it is, "the seventh category is `c7`"
stops being true.

**What the backend actually holds** (migrations 000020–000039), because the two words
do not mean what they look like:

- `master_categories` is a global **template**, not a parent: `name`, `type`
  (`income` | `expense`), `icon`, `color`. Ten rows — six spending (Housing, Food &
  Drink, Transport, Subscription, Utilities, Health, on `c1`–`c6`) and four earning
  (Salary, Bonus, Side income, Investment, on `c1`–`c4`). The `Others` row is gone
  (000039): naming a category on the sheet is one field, and a bucket called Others
  only ever says that nobody decided.
- `categories` is **per user**: `name`, `type`, `icon`, `color`, soft delete, and one
  name per user *per direction* — the partial unique index is on
  `(user_id, type, LOWER(name))` (000034), so the same name can exist once each way.
- **Nothing links the two.** `categories.master_category_id` was dropped in 000037. A
  category taken up from the template is a plain copy and keeps no trace of where it
  came from.

**Nothing is seeded at registration.** A new account owns no categories at all. What
it sees is the template on offer: `GET /categories` and
`GET /categories/options?type=income|expense` both answer the account's own rows
*plus* every master row it has not taken up — matched by name and direction, because
there is no link to match on. A master row arrives with `is_own: false`;
`is_built_in` says whether a name-and-direction pair is one of the template's.

**Posting a master id adopts it.** `ResolveForUser` in `category_repository.go` turns
whichever id a picker handed back into a category the account owns: its own row if
the id is one, otherwise an idempotent copy of the master row. `POST` and `PATCH` on
`/transactions`, the budget writes and `PATCH /categories/{id}` all go through it, so
no caller has to tell the two kinds of id apart. Two consequences: editing a shared
row on `/categories` is what makes it yours, and renaming an adopted one puts its
master row back on offer — a different name is a different bucket.

The routes are the full set — `GET|POST /categories`,
`GET|PATCH|DELETE /categories/{id}`, and `GET /categories/options`.

`/categories` is that list, and it is **a menu of its own, sitting beside Budgets
rather than inside it**. Three reasons, in the order they matter:

- Each is a backend resource with its own table, CRUD and error codes, and the one
  place they touch is `GET /categories/options?type=expense` — the budget form
  *reading* this list, never owning it. `CategoryService.Delete` is the boundary: a
  category with a budget against it, or a transaction filed under it, is refused with
  `CATEGORY_IN_USE`. (The `ON DELETE RESTRICT` on both foreign keys never fires,
  because removal is a soft delete.)
- A menu is the only unit this app grants a permission on. Renaming or removing a
  category reaches every transaction filed under it, so who may do that has to stay
  separable from who may set a limit. (Nothing enforces it yet — every route group is
  behind `Authenticate` only.)
- Adjacency was never the argument for merging: the menus table already has parent
  groups, and `budgets` sits under **money** (`a0000000-…-0002`). Migration 000025
  seeds `categories` into that same parent as `b0000000-0000-0000-0000-000000000015`,
  and `MENU_CATALOGUE` carries the same id for the role editor.

Four things the screen states rather than assumes:

1. **It states no money figure at all.** What was spent per category is the dashboard's
   donut and the insights ranking; what is left of a limit is the budgets screen. A
   second copy of either would be a number with two owners, and the two would disagree
   the first time one changed. This screen answers only what nothing else does: which
   categories exist, which way each runs, what it is drawn with, and whether it is the
   account's yet. The stat strip counts rows, not rupiah. **Keep it that way** — the
   pull to add "spent this month" here is exactly the duplication the split was meant
   to avoid.
2. **The colour is stored, not counted.** `<ColorChoiceField>` asks for a ramp step and
   the editor posts it as `color`, so adding a category above another one does not
   repaint the donut under it. `categories.icon` and `categories.color` (migration
   000026) are `VARCHAR(50)` / `VARCHAR(10)`, both `NOT NULL DEFAULT ''`, holding the
   same `""`-means-default contract as `roles.icon` and `wallets.icon`. The template
   states a tile and a step for each of its rows and adoption copies them, so the
   blank case is narrow: a category named inline from the transaction sheet, which
   posts both blank on purpose. `iconOf` then gives `ICON_BY_CATEGORY_KIND[kind]` and
   `stepOf` gives `RAMP_STEPS[index % 7]`. That last step is the weak one: past seven,
   two categories share a step, and two slices of one colour cannot be told apart.
   **A colour may also be the person's own.** The last tile of `<ColorChoiceField>` is
   the browser's colour well, and what it picks is stored as `#rrggbb` in the same
   `VARCHAR(10)` — so `ColorKey` is `RampStep | HexColor`, and `colorOrBlank` is the one
   reader of either. A step is a class and follows the theme; a hex cannot be a class
   Tailwind saw at build time, so it is the one inline style in the app, and only ever
   through `paintClass` + `paintStyle` (or `sliceClass` + `sliceStyle` on the donut).
   Spread both — never index `RAMP_BG` with a category's colour. The cost is stated in
   the form: a hex is the same in light and dark, so a colour chosen against one ground
   may sit badly on the other.
3. **A shared row is shown, not held.** It has no row of its own behind it, so the
   sheet will not remove it (`removalOf` says why, beside the button), and editing it
   takes it up first. No row is special beyond that: the `Others` fallback, and the
   lock on its type, went with the link that marked it. An own category still in use
   is refused by the backend, and the sheet prints that answer — the list states no
   usage count, so nothing on this side can say it before the attempt.
4. **Naming a category on a transaction is the same act as adding one here.** The
   add-transaction sheet has a **New** button beside its category select;
   `createCategoryInlineAction` commits the category there and then, before the
   transaction it was named for is saved. That is a step of its own on purpose: the
   flow it replaced created the category *while* saving the transaction, and left it
   stranded whenever that save failed — unpickable because the list had not been
   re-read, unrepeatable because the name was now taken.

Two readers, two endpoints, and the difference is deliberate. `getTransactionComposer()`
feeds the sheet from `/categories/options`, so a fresh account has something to pick.
`getTransactionFilterOptions()` feeds the filter bar from `/categories` and keeps the
`isOwn` rows only: narrowing the ledger to a category nothing was ever filed under can
only return nothing. You narrow by what you have, and pick from what you could have.

The screen's reader is `lib/data/category-list.ts`, because `lib/data/categories.ts` is
still the artboard fixture (`CATEGORIES`, `RAMP_BY_CATEGORY_LABEL`). The fixture ledger
reads it, and so does one live path: `categoryIconFor` in `lib/data/transactions.ts`
resolves a row's tile by matching its category *name* against the fixture's labels,
because the list endpoint states `category_name` and no icon. `CategoryKey` survives
only for that fixture.

---

## 4. Architecture — SSR first, CSR only where it must be

**Default to a Server Component.** A file gets `"use client"` only when it needs state,
an event handler, or a browser API — and then it stays as small as possible, with the
data it renders passed in as props from the server.

### What must stay on the server

- All data loading. `lib/data/*` is imported by pages only, never by a client file.
- All filtering, sorting, grouping, and pagination. These read `searchParams`, so the
  server renders the exact list the user asked for. **Never ship the full dataset to the
  browser and filter it there.**
- Page metadata via `generateMetadata`.
- Theme and rail state, read from cookies in the layout so the first paint is correct
  and there is no flash.

### The complete list of client components

Keep it this short. Adding one is a decision, not a detail.

| Component | Why it must be client |
| --- | --- |
| `NavLink` | `usePathname()` for the active state |
| `ThemeToggle` / `ThemeSegment` | writes the theme cookie, flips `data-theme` optimistically |
| `RailToggle` | writes the rail cookie |
| `NavDrawer` | the mobile rail's open flag — `aria-expanded`, Escape, close on navigation |
| `ScreenSkeleton` | `usePathname()` — it is prefetched, so only the browser knows which screen it stands in for |
| `NotificationBell` | open/close popover, outside click, Escape |
| `ProfileMenu` | the avatar's popover — Settings and Sign out — on the same `usePopover` hook as the bell |
| `FilterForm` | debounced typing, instant selects, focus-preserving replace |
| `TrendChart` | hover tooltip over the periods, whichever of its five forms is drawn |
| `ChartKindSwitch` / `useChartKind` | changes a chart's form at once and saves it behind the change |
| `ComparisonChart` | the insights columns' tooltip, and the legend that lifts one category |
| `ShareStrip` | pointing at a part or its name dims the rest |
| `SparkFoot` | the six-month line under a dashboard stat card reads out the month under the pointer |
| `PointerGlow` | one listener that tells the `.panel-live` under the pointer where it is |
| `CategoryChart` | hover links a slice or tile to its key row and reads it out |
| `AppChromeProvider` | the shell's shared state — whether the transaction sheet is open, the entry it is editing, and the toast with its timed dismissal |
| `SlideOver` | the overlay every sheet sits in — focus trap, Escape, scrim |
| `TransactionSlideOver` | the add/edit sheet over `saveTransactionAction` — the direction segment that narrows the category select, and the inline **New** category |
| `ActionButton` / `OpenTransactionButton` / `EditTransactionButton` | a click that reaches `useAppChrome()` — a toast on a preview screen, the sheet blank, the sheet on a row |
| `WalletEditorProvider` | the add/edit slide-over over `saveWalletAction`, plus the kind select that reveals a card’s fields |
| `CategoryEditorProvider` | the add/edit sheet over `saveCategoryAction`, plus the type select the icon follows |
| `BudgetEditorProvider` / `AddBudgetCard` | the shared budget form over `saveBudgetAction` — the New sheet the grid's last tile opens, and the sheet every row's pencil opens |
| `RecurringEditorProvider` / `AddRecurringButton` | the shared recurring form over `saveRecurringAction` — the New sheet, the edit sheet, and the sheet that confirms a payment |
| `GoalEditorProvider` / `AddGoalCard` / `GoalCardActions` | the shared goal form over `saveGoalAction` — the New sheet, the edit sheet with its contribution history, and the sheet that adds or withdraws funds |
| `components/shared/shared-editor.tsx` | the shared budget's sheets, each opened by its own button — start another budget, settings (rename, delete or leave), invite, add or edit a category, record an entry — plus removing members and entries and answering an invitation, each over one action in `lib/shared/actions.ts`. Only the very first budget is an inline form, on a screen with nothing else on it |
| `IconChoiceField` | the catalogue search — a lazy fetch of the index, the query, and the pick it adds to the radios |
| `ThresholdField` | the Notify-me-at segments, the Custom field they reveal, and the line pricing the choice |
| `UserEditorProvider` | same, plus `useActionState` over `saveUserAction` |
| `RoleForm` | the live permission grid, posting to `saveRoleAction` |
| `RemoveUserButton` / `RemoveRoleButton` | confirm before the delete form posts |
| `DateRangeField` / `Calendar` | the audit bar's range control — the grid that takes over from the native date inputs |
| `DateField` | a form's one-day field on the same `Calendar` (`single`), posting `YYYY-MM-DD` through a hidden input |
| `AuditExportPopover` | pick the period, fetch `/audit/export`, hand the browser the file |
| `SignInForm` / `RegisterForm` | `useActionState` — pending state, inline errors |
| `ResetRequestForm` / `NewPasswordForm` | same |
| `AppError` (`app/error.tsx`) | an error boundary must be a client component |

The auth forms and the two access editors post to real mutations — Server Actions in
`lib/auth/actions.ts` and `lib/access/actions.ts`. Each is a thin
`<form action={formAction}>` over one of them, so the auth cards still work with
JavaScript switched off; the client half only adds the pending label and the per-field
error. The role matrix posts one hidden `grant` value per ticked cell rather than a
JSON blob, so the server reads the permission rows straight off the `FormData`.

Every live domain keeps its mutations the same way, one `"use server"` file each:
`lib/wallets/actions.ts`, `lib/categories/actions.ts`, `lib/budgets/actions.ts`,
`lib/transactions/actions.ts`, `lib/recurring/actions.ts`, `lib/goals/actions.ts`,
`lib/shared/actions.ts`, and `lib/dashboard/actions.ts` for the layout cookie. A new domain adds a file of its own
rather than a function to one of these.

### URL contract

State that survives a reload lives in the URL, never in React state:

```
/dashboard      ?trend=weekly|monthly &edit=1
/transactions   ?q= &category= &wallet= &range= &type= &page= &size=
/users          ?q= &role= &status= &sort= &page= &size=
/roles          ?q= &sort= &page= &size=
/audit          ?q= &actor= &module= &status= &severity= &from= &to= &page= &size=
/shared         ?budget= &month=   (an id, falling back to the first budget; an earlier YYYY-MM, falling back to this month)

/sign-in        ?next= &status=
/reset-password ?step=request|reset
```

On `/transactions`, `category` and `wallet` carry **ids**, not names — the options are
read live, so the page validates each against the list it just fetched before the
query is built. `range` is one of three presets, resolved to RFC3339 bounds in
`+07:00`; `type` is `income` | `expense`.

Filter bars are plain `<form method="get">` — they work with JavaScript disabled, and
`FilterForm` only adds timing on top: a `<select>` applies at once, typing waits out a
350ms debounce, and Enter applies immediately. Each goes through `router.replace`, not
a native submit, so the search box keeps focus and caret while the rows update behind
it and the back button does not walk one keystroke at a time. Parse every param through
`lib/search-params.ts`; never trust a raw string. Changing any filter resets `page` to 1
— which is simply what happens, since `page` is not one of the bar's fields.

`?sort=` is the backend's own convention — a column name, `-` prefixed for descending —
and only the columns `dto.userSort` / `dto.roleSort` whitelist are accepted, so
`readSort` drops anything else before it leaves. `<SortHeader>` is a link that rewrites
the param, so ordering ships no JavaScript and survives a reload.

### The dashboard is arranged by its reader

Which panels show, in what order and how wide is a `DashboardLayout`, kept in the
`ll-dashboard` cookie and parsed by `lib/dashboard-layout.ts`. It is a cookie for the
reason the theme is: the page reads it on the server, so the first frame is already the
saved arrangement and nothing shuffles after hydration. `toRows` turns it into rows —
two halves side by side share one, a half with no half beside it takes the row.

Arranging is `?edit=1` on the dashboard itself, and **it ships no client component**.
Every control in `components/dashboard/layout-editor.tsx` is a submit button in a plain
form over `changeDashboardLayoutAction`; a click is one round trip that rewrites the
cookie and returns the screen re-laid. That was chosen over drag-and-drop on purpose:
buttons work with a keyboard, a screen reader, a phone and JavaScript off, and a drag
layer would be a library and a client boundary around panels that are server-rendered.
If dragging is ever added, it goes on top of these buttons, not instead of them.

**The form of a chart is part of the arrangement.** The two chart panels each carry
a `chart` in their placement — a fourth field in the same cookie, so a cookie written
before it existed still reads whole — and the edit bar picks it with the same kind of
submit button. `TREND_CHARTS` is bars, line, area, mirrored and net; `CATEGORY_CHARTS`
is donut, ranked, stacked and treemap. Each list holds only forms that are honest for
what the panel measures, which is why three obvious ones are absent: income stacked on
expense sums two figures nobody adds, a pie is the donut without room for its total,
and a radar implies an order the categories do not have. The net form has a scale of
its own (`netHeight`), since against the income/expense peak a month that broke nearly
even would be a bar too short to see. Every form's geometry is still computed on the
server — `toDonut` hands each segment its arc, its two widths and its treemap tile
(`squarify` in `lib/treemap.ts`), and `toBars` the shares a line plots — so adding a
form is a name in one of those lists, a label in `CHART_LABEL`, and a branch in
`TrendChart` or `CategoryChart`.

To add a panel: a name in `DASHBOARD_WIDGETS`, a row in `WIDGET_META`, a renderer in
`WIDGET_BY_ID`. `parseLayout` appends a panel the stored cookie has never heard of,
visible, so it does not start life hidden from everyone who arranged before it existed.
A hidden panel's request is skipped where the panel is its only reader (budgets today).

The cost, stated: the layout follows the browser, not the account. There is no
preferences endpoint on the backend; the day there is, only the two ends of
`changeDashboardLayoutAction` and the one `parseLayout` call in the page change.

### Data layer

`lib/data/<domain>.ts` exports `async` query functions (`getTransactions(filters)`,
`getUsers(filters)`, …) that pages `await`. That async boundary is what made the next
step cheap: **users, roles, the audit log, the sidebar menus, wallets, categories,
budgets, transactions, recurring, goals, reminders, insights, shared budgets and the
dashboard are live** — they call `ledgerline-backend` through `lib/api/`, and no
component changed when they stopped being fixtures. **Settings** is still a typed
fixture behind the same signature.

Wallets is the one screen served by two calls that must agree: `GET /wallets` for the
cards and `GET /wallets/overview` for the headline. `getWalletsScreen()` awaits both
together and hands back one object, because the summary bar is a split of the very
cards printed under it — read a moment apart, the legend could name a wallet the total
does not count. The overview is summed in SQL, so the totals are never re-derived here;
only the per-wallet shares are, from the same list the cards come from. Both read the
running balance — the same per-wallet expression, reached through a derived table in
`wallet_repository.go`, so a headline summing one figure while the cards print another
is not a state the two can reach. Nothing syncs a balance, so the age of the figure it
started from is measured against `todayInJakarta()` — the real day, not a fixture's
frozen `TODAY`.

**An icon key is a contract, not a picture.** `roles.icon` (migration 000019),
`wallets.icon` and `menus.icon` are each a `VARCHAR(50)` holding a *name this app can
draw* — a sprite symbol or a `lucide:` catalogue icon, never a path, never markup. The
column takes any string, so the contract is kept here, in two strengths.
`iconNameOrBlank` in `lib/icon-choice.ts` checks a sprite name exactly and a catalogue
name by shape only, because it is imported by client forms and the full name list is
two thousand strings none of them needs. `knownIconOrBlank` in `lib/api/icon-key.ts` is
the strict one — it also asks the generated name set — and it is what every action
sends through and every reader draws through, so a name that would render an empty tile
is neither stored nor shown.

`""` is the column's own way of saying "no icon of its own", which is why an action
stores that rather than guessing a default. Only the read path knows enough to resolve
it, and it resolves it differently per domain: `defaultRoleIcon` gives the shield /
group pair the roles list drew before the column existed, `ICON_BY_KIND` gives a wallet
its kind's tile. Every seeded role is still `NULL` there and renders exactly as it
always did.

`<IconChoiceField>` is the one picker every screen uses. Its shortlist is a radio group
rather than a select — the whole point of the field is seeing the icon, and native
radios mean the arrow keys work and the common answers post with JavaScript off. Under
the shortlist a search box reaches the whole catalogue; a match that is picked joins the
radios as the checked one, which is how it posts. It takes `value` +
`onChange` or a bare `defaultValue`, exactly as `<SelectField>` does, because roles want
a plain form while the wallet editor drives it: a new wallet's icon follows the Type
select until someone picks a tile, and then it stops. Each domain names its own
shortlist (`ROLE_ICON_CHOICES`, `WALLET_ICON_CHOICES`) and `withCurrent` appends
whatever the record is already wearing, so a value set through the API stays selectable
rather than silently swapping on the next save.

The audit log is the one that filters, sorts and pages entirely in the database:
`/audit-logs` takes every filter the bar sets, `/audit-logs/overview` feeds the four
cards, `/audit-logs/options` fills the dropdowns, and `/audit-logs/export` streams the
CSV that `app/(app)/audit/export/route.ts` pipes to the browser — the token is in an
http-only cookie, so the download has to pass through the server. `detail_text` is what
a row prints; the structured `details` beside it is narrowed per kind in
`lib/api/audit-detail.ts` and is what a future detail drawer will read.

The API layer is server-only. `lib/api/client.ts` is the single door; each endpoint
module narrows its payload into a real type; an expected failure — a rejected login, a
validation error, an unreachable API — comes back as `{ ok: false }` rather than a
throw. The access token is read from the http-only cookie by `requireAccessToken()` and
never enters a React tree.

**`code` is the contract, `message` is for people.** The backend publishes its catalogue
in `ERROR_CODES.md` (generated from `internal/domain/error_codes.go`, which is the one
to read when the two disagree — as they do today: every `WALLET_*`,
`TRANSACTION_*` and `MASTER_CATEGORY_*` code is in the Go file and not in the document,
which still lists a `CATEGORY_INVALID_SLUG` the Go file dropped); `API_ERROR_CODES`
in `types/api.ts` mirrors it, and `MESSAGE_BY_CODE` in `lib/auth/form-state.ts` is the
only place a code becomes a sentence. Never branch on `message`, and never parse it. A
code released after this client was written lands on `UNKNOWN` and keeps the message the
API sent, so a new backend release degrades to the backend's own wording rather than to
"we could not read that".

Two fields ride along with every failure. `request_id` matches the `X-Request-ID` header
and the server's log line, so it is printed — but only on `INTERNAL_ERROR`, where the
fault is theirs and someone will go looking for the log. `retryAfterSeconds` comes off
the `Retry-After` header, which the backend sets on a locked account, the reset
cooldown, and the rate limiter; `WAIT_LEAD` turns it into "try in about 4 minutes"
rather than a vague "wait a moment".

**A failed `/auth/me` is not automatically a dead session.** Only `AUTH_TOKEN_MISSING`,
`AUTH_TOKEN_INVALID`, `AUTH_TOKEN_EXPIRED` and `UNAUTHORIZED` end one; a 500, a timeout
or an unreachable API means the backend is unwell while the cookie is still good.
`requireProfile()` redirects on the first set and **throws** on the second — redirecting
there would both lie and loop, because the proxy sends a live cookie straight back to
`/dashboard`. `app/error.tsx` catches the throw.

Gaps the screens work around today, each marked where it bites:

- `GET /users` has no `role` or `status` filter, so one `per_page=100` window is
  fetched and the two selects are applied on the server. Past that many accounts they
  need to be real query params.
- `GET /roles` sends an empty `permissions` array — only `GET /roles/{id}` hydrates it
  — so the list shows no grant count and the user editor shows the role's description
  in place of the artboard's inherited-module tags.
- `PATCH /wallets/{id}` reads an absent `credit_limit` or `due_day` as "unchanged", so
  neither can be cleared on a wallet that is still a card — blanking the field in the
  sheet keeps the stored figure, and `CardFields` says so. Changing the kind away from
  `card` clears both, which is the only way back today.
- A transaction has to be kept in the currency of the wallet it names, and its type
  has to match its category's — `TRANSACTION_CURRENCY_MISMATCH` and
  `TRANSACTION_CATEGORY_MISMATCH`, both enforced on create and on patch. The sheet
  only offers the matching half of the categories, so the second cannot be built. The
  first still can: a new entry posts `IDR` whatever wallet is picked, so a USD wallet
  is refused rather than filed where no balance would ever count it. The fix is for
  the sheet to offer base-currency wallets only, or to post the chosen wallet's own
  currency. `GET /wallets/options` answers `{id, name, currency}` now — the recurring
  form already reads it — so the sheet has what it needs and only has to use it.
- Spending past what a wallet holds is allowed on purpose. A stated balance is a claim
  about a date, so refusing a real entry against a possibly stale figure would only
  punish recording late — it reads as a negative balance and an **Overdrawn** line
  instead of an error.
- `note` is required on a transaction. The backend refuses a blank one on create and on
  patch, so the sheet's textarea is `required` rather than optional as the artboard
  drew it.
- `GET /transactions` states `category_name` and `wallet_name` but neither icon, so a
  ledger row's tiles are resolved from the names: `categoryIconFor` against the
  artboard's seven labels, `walletIconFor` against the fixture's five wallet names.
  A category or wallet under any other name wears its direction's tile or the generic
  wallet, whatever was chosen for it on its own screen. The fix is two fields on the
  list row.
- **The transactions subtitle is still the fixture's.** `app/(app)/transactions/page.tsx`
  prints `transactionsSubtitle()` from `lib/data/ledger.ts`, so the live list sits
  under "56 entries this month across 5 wallets" whatever the account holds. The
  `total_items` the list already returns is what it should count.
- **The bell costs a request on every screen.** `<AppScreen>` streams it into `<AppHeader>`
  behind a `<Suspense>`, so nothing waits for it, but each page render also reads `GET /reminders` — three reads on the
  backend (schedule, budgets, goals). A role that may not read `reminders` skips the
  call and gets an empty bell rather than a 403.
- The sheet's impact line costs a request on every screen. `app/(app)/layout.tsx`
  awaits `getBudgets()` for `budgetWidths`, and the sheet matches a budget to the
  picked category by *name*. An id on both sides, read when the sheet opens, is the
  shape it should take.
- **Only a sign-in is written to the audit log.** `auth_service.go` records
  `auth.login`, succeeded and failed, and that is every `recordAudit` call there is.
  The user, role and wallet services are each handed an `AuditLogRepository` and never
  call it; the category, budget and transaction services are not handed one. So
  nothing a person changes leaves a trail — and it bites hardest on a category
  rename, which reaches every transaction filed under it.
- Actions are dotted codes (`auth.login`) and the backend ships no label for them,
  unlike modules and severities. `lib/audit-labels.ts` names the ones it knows and
  prettifies the rest, so a newly recorded action reads sensibly without a release.
- `GET /categories` and `GET /budgets` return their lists whole and do not page. Fine
  for a household's handful; past that they need the same `page` / `per_page` the
  other lists take.
- `DELETE /categories/{id}` is guarded on both sides now — a budget or a transaction
  still pointing at the category answers `CATEGORY_IN_USE` — but the list states no
  usage count, so the sheet cannot say so before the attempt.
- A new account has no category of its own until it files something or edits a shared
  row. That is by design, and it is why every picker reads `/categories/options`
  rather than `/categories`.
- **`spent` is summed from transactions.** `spentThisCycle` in `budget_repository.go`
  sums the expense rows of the budget's own category *and* currency inside the
  calendar month, negated because the table stores an expense negative.
- **`rollover` is computed too, with three limits worth knowing.** `carried_over`
  is last cycle's unspent amount and nothing older, because `budgets` keeps no
  history of `monthly_limit` — last cycle is measured with *today's* limit, so
  raising a limit enlarges the carry it hands this cycle. It is clamped at 0, so
  last cycle's overspend is not carried as a debt. And it is 0 in the cycle a
  budget was created in, which is the only reason a brand-new rollover budget does
  not start on a doubled limit. `remaining`, `used_percent` and `is_over` all
  answer against `monthly_limit + carried_over`, while `total_budget_allocated`
  and the overview's `shares` stay the plan alone.
- **The month is the server's, not Jakarta's.** `GET /budgets` and `/budgets/overview`
  take no `?period=`, and `GET /transactions/overview` takes a `?month=YYYY-MM` this
  client never sends, so each falls back to the server's own clock and zone. The two
  halves of a budget do not even read the same one: `spent` and `carried_over` are
  windowed by Postgres's `date_trunc('month', NOW())`, while `days_left` and
  `cycle_elapsed_percent` come from Go's `time.Now()`. Meanwhile the transactions
  list is bounded here, in `+07:00`. It only shows near a month boundary.
- `GET /categories/options` answers `{id, name, type}`, so it cannot say which
  categories already have a budget. `toChoices` subtracts the budget list on this
  side; past a household's handful that belongs in the query.
- There is no `GET /menus`. `/auth/me` returns only the menus the signed-in role may
  *read*, which is the right list for the rail and the wrong one for the role editor,
  so `MENU_CATALOGUE` in `lib/access/menus.ts` carries the ids the migrations pin.
  Delete it the day that endpoint exists.

### A money figure is summed once, by the backend

Transactions are live. `transactions` (migration 000029) holds `category_id`,
`wallet_id`, `name`, `note`, `type`, a signed `amount`, `currency` and `occurred_at`,
with a CHECK that pins the sign to the type: income is positive, expense negative.
The routes are `GET|POST /transactions`, `GET|PATCH|DELETE /transactions/{id}`,
`GET /transactions/overview` and `GET /transactions/trend?range=weekly|monthly`.

**Nothing on this side re-derives a figure the API stated.** That is the rule the
fixture ledger was written to enforce, and it survived the move: a total has one
owner, so a figure on one screen cannot disagree with the same figure on another.

- **`/transactions`** is one read. `GET /transactions` answers the page grouped by
  day, with a `summary` beside it that was summed in SQL over the whole filtered set,
  not the page. `getTransactions` turns the summary into the four stats and the
  groups into `LedgerDay`s. The one sum made here is a day's net, folded in `netOf`
  from the rows that day carries on this page.
- **`/dashboard`** is `getDashboardScreen(mode)`, four reads awaited together: the
  transactions overview, the trend, `/wallets/overview` and `/wallets`. The overview
  answers the reported month *and* the one before it in a single call, because every
  delta on the screen divides one by the other and two calls could read the ledger a
  transaction apart.
- **A delta that cannot honestly be made is `—`, not `0%`.** An empty earlier month is
  no comparison at all, and "0%" beside a month that earned nothing would read as
  "unchanged". The balance card goes further: its opening figure is inferred by taking
  the month's net back off what the wallets hold now, and `dashboardBalanceBlocked`
  hides the delta when that inference is wrong — a wallet is overdrawn, or a counted
  base-currency wallet had its balance restated this month.
- **A failure takes down a panel, not the page** — unlike `/budgets`. No panel here
  states the sum of another, so one unreadable answer is one panel saying so beside
  three that are still true. The stats and the donut are the exception: one read,
  one error between them.
- **The recent panel is unbounded on purpose.** `getRecentTransactions()` asks for the
  newest seven with no date filter, so an empty answer means exactly one thing —
  nothing has ever been recorded — and the setup checklist can tick its last step
  from it.
- **The setup checklist is ticked from data, never from a flag.** `getSetupChecklist`
  names three steps — categories, a wallet, a first entry — and retires the card the
  moment all three hold. A read that failed is not a step left undone, so the card
  stays out of the way rather than tell an account with wallets that it has none.
  The categories step counts the shared rows too, so it is ticked from the start.

**One sheet records and corrects.** `<TransactionSlideOver>` is mounted once in the
app layout and opened through `<AppChromeProvider>` — `openTransaction()` blank, or
`openTransaction(draft)` from a row's pencil. The row already carries its `draft`, so
opening the sheet reads nothing a second time. It posts to `saveTransactionAction` in
`lib/transactions/actions.ts`, with every input named for the backend's own json tag,
for the reason the wallet form does it. Three things it settles before the call: the
amount is typed as a magnitude and signed from the direction, a date and an optional
time become one `occurred_at` stamped `+07:00`, and an existing entry keeps the
currency it arrived in, so editing the note of a dollar row cannot redenominate it.
The direction segment narrows the category select to the half that can carry it. With
no wallet to record against, the sheet says so and links to `/wallets` rather than
open on an empty select.

**A row states what it is quoted in, and a total never crosses that.** Every
transaction carries a `currency`, and the backend refuses one that differs from its
wallet's. `formatSignedMoney(amount, currency)` is the one way a row prints; there is
no rupiah-only signed helper to reach for by accident. Anywhere rows are summed the
answer is a `MoneySum[]`, one total per currency, never a number. The base currency is
the backend's, arriving as `base_currency`: the stats strip states it at stat weight
and puts the rest in the card's `note` — "Plus $1.180,00, unconverted" — and a day
heading prints its nets side by side rather than adding them. The dashboard counts
the base currency alone and says what it left out: "2 entries in another currency,
not counted here". An exchange rate is what would replace all of that, and nothing
fetches one.

The artboard's Amount filter is gone with its rupiah buckets — "Under Rp100.000"
cannot be true or false of twenty dollars. The bar filters by **Type** instead, which
is what the backend takes.

**The fixture ledger is what the preview screens still read.** `lib/data/transactions.ts`
still carries August 2026 written out — 54 rupiah rows and two in USD — and
`lib/data/ledger.ts` is still the one reducer over them. It exists because the
artboard hand-wrote its rows *and* its totals and the two never agreed: fourteen
transactions adding up to Rp6.958.000 against a headline of Rp12.780.000. So the
totals were deleted and the month was written out. What reads it now is short:

- `lib/data/analytics.ts`, the live dashboard, takes `shareOf` from it and nothing
  else.
- `transactionsSubtitle()` — a leak onto a live screen, listed with the gaps above.

The rest of `ledger.ts` — `spendByCategory`, `monthlySpendByCategory`, `risingStreak`
and the other readers the fixture insights used — has no caller now that `/insights`
is live. It goes with the file the day the transactions subtitle stops reading it.

Inside the fixture the old rule still holds: nothing downstream of `ledger.ts` types a
figure of its own. Three things in it are input rather than derived — the
`OPENING_BALANCE` August started from, the five month-end rollups before the ledger
begins, and the recurring schedule's `dueDay` + `amount`. `TODAY` (`2026-08-27`) is
the fixture's day and nothing live may read it; a live path asks `todayInJakarta()`.
Weekdays are derived from a row's ISO date by `formatDayHeading`, on both paths —
every one the artboard printed was a day out.

**A screen still on the fixture says so.** `PREVIEW_CODES` in `lib/access/menus.ts`
names them — none, now that shared is live — which marks the rail
item, and each of those pages passes `<AppScreen isPreview>` for the banner.
A new account must not read someone else's goals and bills as its own. A
code leaves that list, and the page drops the prop, the day its screen is served from
the API.

### A recurring item is a schedule; its payment is confirmed by hand

`recurrings` (migration 000040) holds a name, an `amount`, a `frequency`
(`weekly` | `monthly` | `quarterly` | `annual`), a `next_due_date`, `is_paused`, and
the wallet and expense category a payment will be filed against. The currency is not
posted: it is the wallet's, taken when the item is saved. The routes are
`GET|POST /recurring`, `GET|PATCH|DELETE /recurring/{id}`, `GET /recurring/overview`
and `POST /recurring/{id}/confirm`.

**Nothing is recorded on its own.** There is no scheduler. A due item stays due until
somebody presses the tick on its row; the sheet it opens offers the amount, the day it
was paid and a note, and `confirm` then does two things in one database transaction —
it creates the expense through the transaction service, so every rule a hand-typed
entry meets is met here too, and it moves `next_due_date` on by one step. The step is
taken from the scheduled date, not from the day it was paid, and `anchor_day` keeps a
31st from settling on the 28th after February. An item two cycles behind is confirmed
twice. A paused item is refused with `RECURRING_PAUSED`.

`getRecurringScreen()` awaits the list and the overview together, for the reason
budgets does. The overview is base currency only and says how many active items it
left out; **Monthly commitment** spreads each item over a month (a weekly one is
× 52 ÷ 12). It takes `?date=` and this client sends `todayInJakarta()`, so "due in 7
days" is measured against the reader's day rather than the server's. The list does not
page — `paginate()` slices it on the server, as it did the fixture.

Left out on purpose: the artboard's "Remind me 3 days before" toggle. Nothing sends a
reminder yet, and a stored flag with no consequence is what `rollover` used to be.

### A goal is a target; what it holds is summed from its contributions

`goals` (migration 000041) holds a name, an `icon`, a `target_amount`, an optional
`target_date`, and the wallet the money is kept in. As with recurring, the currency is
not posted: it is the wallet's, taken when the goal is saved, and a goal that already
holds money refuses a wallet in another currency (`GOAL_CURRENCY_LOCKED`).
`goal_contributions` beside it holds signed rows — positive puts money aside, negative
takes it back out — and **saved is their sum, never stored**. The routes are
`GET|POST /goals`, `GET|PATCH|DELETE /goals/{id}`, `GET /goals/overview`, and
`GET|POST /goals/{id}/contributions` + `DELETE /goals/{id}/contributions/{cid}`.

**Putting money aside is an earmark, not a transaction.** Moving savings toward a goal
is not spending, so no expense is recorded and no wallet balance moves; the sheet says
so in one line. A withdrawal that would take the goal below zero is refused with
`GOAL_INSUFFICIENT_SAVED`, whose message names what the goal holds. A mistake is
corrected by removing the row from the edit sheet's history, not by editing it.

**Every figure on a card is the backend's**, measured against the `?date=` this client
sends: `percent` (floored, so a goal one rupiah short never reads 100%),
`monthly_pace`, `required_monthly`, `projected_month`, `months_behind` and `status`
(`achieved | on_track | behind | overdue | in_progress | no_pace`). The pace is
averaged over at most three **complete** months, and never the month the goal was made
in — so an opening balance typed on day one is not mistaken for a rate of saving, and a
new goal says "Pace after a full month" rather than projecting from nothing.
`Goal.Progress` in `internal/domain/goal.go` is the one place that is decided.

**The savings streak is read from the ledger, not from goals.** `GET /goals/overview`
answers twelve months of income and expense, each `kept` (at least 30% of income
stayed), `missed`, `no_income` or `in_progress`. The month today falls in joins the run
once it qualifies and never breaks it, because the first week of a month has not had
its income yet. The threshold is the backend's `SavingsStreakPercent` and arrives in
the payload, so the sentence quoting it cannot drift from the rule.

Left out on purpose: the artboard's "Auto-transfer on payday" toggle. Nothing moves
money on its own here, and a stored flag with no consequence is what `rollover` used to
be.

### A shared budget is a ledger of its own

`shared_budgets` (migration 000044) is a budget several accounts keep together. Beside
it: `shared_budget_members` (one row per person, `owner` | `member`, `active` |
`invited`), `shared_budget_categories` (a name and a `monthly_limit`) and
`shared_budget_entries` (a positive `amount` whose `kind` is `contribution` — money put
into the pot — or `expense`, always under a category). The routes are
`GET|POST /shared-budgets`, `GET|PATCH|DELETE /shared-budgets/{id}`,
`POST /shared-budgets/{id}/leave`, `POST /shared-budgets/{id}/members` +
`DELETE …/members/{memberId}`, `POST …/categories` + `PATCH|DELETE …/categories/{cid}`,
`GET|POST …/entries` + `DELETE …/entries/{eid}`, and `GET /shared-budgets/invites` +
`POST /shared-budgets/invites/{id}/accept|decline`, all behind the `shared` menu.

**Nothing crosses into anyone's own books.** An entry is not a transaction and moves
no wallet, for the reason a goal contribution does not: a household's spending must
not appear in another account's ledger, and a member's private transactions must not
be readable by the household. The form says so in one line.

**A budget you are not on does not exist.** Every read goes through the caller's own
active membership, so an outsider — or an invitee who has not accepted — gets
`SHARED_BUDGET_NOT_FOUND`, never `FORBIDDEN`. Inside it, the owner alone renames,
deletes, invites, removes and edits categories (`SHARED_OWNER_ONLY`); every member
records entries, and an entry is taken back by its author or the owner
(`SHARED_ENTRY_NOT_YOURS`). The owner cannot leave; they delete the budget instead.

**An invitation is addressed to an email, not an account.** It is a member row with no
user yet, so somebody can be invited before they register; it shows on their `/shared`
the next time they sign in, matched on their account's email, case ignored. No email
is sent — the mailer only knows the reset OTP — and the invite form says so.

**Every figure is the backend's, per calendar month.** `GET /shared-budgets/{id}?date=`
answers the month's `spent`, `contributed`, `balance` (the one minus the other), the
`limit` — the sum of the categories' limits, never stored — and `used_percent`, plus
each category's and each active member's share. What someone no longer on the budget
recorded is `former_spent` / `former_contributed`, so the member split still adds up to
the total; the ribbon draws it as a muted share. A category with expenses this month
cannot be removed (`SHARED_CATEGORY_IN_USE`), because its meter would vanish while its
spending stayed in the total. This side computes one thing: how wide each member's
share of the ribbon is, from the very figures its legend prints.

**An earlier month is read and corrected, not set up.** `?month=YYYY-MM` opens one, sent
on as that month's `date`; a future or malformed one is this month. An entry may be dated
back, so saving one opens the month it landed in, and it can be taken back there. Limits
are not kept per month: an earlier month is measured against today's, and says so, and
adding entries or editing categories stays on the current one. A category removed since
is still listed for a month it was spent under, so the meters add up to the total.

### A reminder is what the records already say

`GET /reminders` stores nothing and sends nothing. It reads three lists as they stand —
active recurring items due within 30 days (overdue ones included), the budgets the
budget overview already flags, and goals that are `achieved`, `behind` or `overdue` —
and `lib/data/reminders.ts` phrases them. Because the budget alerts are the overview's
own `NeedAttention` list, the bell cannot raise an alarm the budgets screen does not
also show. The route has a menu of its own (`reminders`), so a role may see reminders
without the right to edit the schedule or the budgets.

`getNotifications` orders the bell: overdue bills, budgets over their limit, bills due
within a week, budgets at their threshold, then goals — five at most. It says "N to
look at", not "N new": nothing tracks what has been read.

Left out on purpose: the artboard's **Delivery** panel (push, email digest, WhatsApp).
Nothing sends a reminder, and three toggles that change nothing would say otherwise;
the screen states that in one line instead.

### Insights compare finished months

`GET /insights` answers figures only: six months of base-currency spending by category
(`MonthlyCategorySpend`, one SQL pass), the same twelve-month savings streak, and the
schedule's next 14 days. Every sentence is written in `lib/data/insights.ts`.

**A month still in progress is never a side of a comparison.** The four cards and the
ranking read the *last complete* month against the one before it, because an unfinished
month always looks cheaper — "Transport is down 80%" on the 3rd is an artefact, not an
insight. The chart shows all six months and marks the current one `*`. A card is only
drawn when its data supports it: no category rose, no rising card; no income in the
month, no savings card; nothing scheduled, no cash-flow card.

The artboard's "Export analysis (CSV)" is real now: `/insights/export` is a route
handler that writes one row per month and category from the same endpoint, gated on
the `insights` menu like the audit export.

### A budget is a limit somebody chose, and nothing else

Its `monthly_limit`, `alert_threshold_percent`, `is_fixed` and `rollover` are input;
what it has spent is summed per cycle by the backend and never stored. `budgets`
(migration 000027) holds one row per category, enforced by
`budgets_user_category_unique_idx`, with the fixed rule in SQL as well as in the
form: `budgets_fixed_threshold_check` refuses any threshold but 100 on a fixed row.

**A carry moves the denominator, so every line that uses it says so.** `rollover`
was a stored flag with no consequence until the backend started summing
transactions; now a budget that underspent last cycle arrives with `carried_over`
beside its `spent`, and `remaining`, `used_percent` and `is_over` are all measured
against `monthly_limit + carried_over`. So that sum is what a card states the
spend against — `spendableOf` in `lib/data/budgets.ts`, the mirror of
`Budget.EffectiveLimit()` in the service — because "Rp30.000 of Rp2.000.000"
beside "Rp3.470.000 left" is two answers to one question. Naming the rest is the
other half of that: the meta line reads "Rp1.500.000 rolled over" in place of
"rolls over", the allocation panel prints "plus Rp800.000 rolled over" under a
total that is still the plan alone and tags the share "of allocation + rollover"
rather than quoting a denominator it did not divide by, and `alertNote` prices the
threshold against the carry too, since that is the figure the alert will fire on.
A budget with rollover on and nothing carried in still says "rolls over" — that
is the setting, and it holds for the cycles after this one.

**Two calls serve the screen, and `getBudgetsScreen()` awaits them together** —
`GET /budgets` for the cards, `GET /budgets/overview` for the panel above them —
for the reason `getWalletsScreen()` does: the header states the sum of the very
cards printed under it, and read a moment apart the two could disagree in front of
somebody who can add six figures themselves. A failure on either empties the whole
screen; only `GET /categories/options?type=expense` degrades on its own, because it
feeds nothing but the "New budget" sheet, and the grid's last tile then says why it
is offering nothing.

**Every percentage is the backend's whole number, used as it arrives.** `toneFor`
here and `budgetAttention` in the service compare the same two integers —
`used_percent` against `alert_threshold_percent` — so a card cannot be amber while
the attention list above it stays silent. Re-deriving a ratio on this side is how
that pair would come apart, which is also why the overview's `shares` are taken as
apportioned rather than recomputed: the backend already gave the rounding leftovers
to the last share so the ribbon closes.

**Notify me at is a threshold, not a menu of three.** The artboard offered 70/80/90
— 70% was used by nothing, and the 75% Utilities was already set to could not be
reached at all. `THRESHOLD_PRESETS` is now the values actually in use (75/80/90) and
`Custom` reveals a field for everything else, read by `parsePercent`, which answers
`null` rather than 0 for the same reason `parseFigure` does: a threshold read as 0%
would alert on every budget at once and give no sign that it failed. The presets post
`alert_threshold` as native radios, so the three common answers still work with
JavaScript off; only Custom needs it. Under the control sits the figure the
percentage lands on, because nobody thinks "85%" — they think about when they will be
told, and the limit is already on screen to say it with.

Add and edit are one `<BudgetFields>`, the lesson wallets already records. It matters
twice over here: before this a threshold could only be chosen at creation, and the
six budgets that already existed had no edit affordance at all. A budget's category
cannot be changed, because the pairing of a category with a limit is what the budget
*is*; and only an expense category can be budgeted, since a limit on money coming in
measures nothing — the backend answers `BUDGET_INVALID_CATEGORY`, and the form asks
the options call for `?type=expense` so the select never offers one. That list holds
the shared template rows too, and posting one adopts it, so a budget can be set on a
category the account has not filed anything under yet.

**The track shows where the threshold is.** A row states "Alerts at 80% of limit" in
words and then draws a bar that said nothing about where 80% fell — the one number
deciding when the row turns amber was invisible on the thing measuring it, which
started to matter the moment the threshold became free text. `<ProgressTrack marker>`
scores it. The tick stands 4px proud of the track at both ends on purpose: tinted to
read against the rail it would vanish on a pale fill, and tinted for the fill it would
vanish on the rail, so it is drawn where neither can hide it. Shading the rail past the
threshold instead was tried and rejected — quieter, but it reads as a smudge rather
than a mark, and it disappears exactly when the fill is deep enough to matter.

**A settled fixed payment greys out.** Taking rent out of amber was right; leaving it
the same colour as a budget at 62% was not — "paid in full" is a state, not the absence
of one. A fixed commitment that has landed takes the `muted` tone and its tag reads
**Paid** rather than "100%", because a percentage of a single payment says nothing: it
is paid or it is not. The eye should pass over what is done and stop on what is not,
which is also why the attention list names the two tones it wants rather than excluding
the one it does not.

**A fixed payment has no approach to warn about.** Rent goes from nothing to its whole
limit in one transaction, so a threshold on it fires every month, for ever, with
nothing to be done — an alarm that always sounds is the same as none. `isFixed` takes
such a budget out of amber entirely: it reports only when it goes *over*, which on a
fixed commitment means the amount itself changed, and that is the thing worth being
told. The editor hides the threshold control for one, and `budgetsSubtitle` quotes the
lowest threshold among the budgets that still have one. Raising the threshold to 100%
instead does not work — `toneFor` warns at `>=`, and rent lands on exactly 100%.

**What has been spent is a fact, not a caption.** The artboard set it as an 11.5px
muted line under the allocation bar — the smallest text on the panel, for the figure
the screen is opened to read. It is an `InsetBlock` now, with the amount at stat
weight and the share as a `Tag`, so it reads as its own statement rather than a
footnote on the total above it. Under it sits the pace: a share of the allocation
means nothing alone, and 90% spent with 87% of the cycle gone is the sentence someone
can act on, so the overview's `cycle_elapsed_percent` supplies it. The amount stays
`text-text` — tinting spend green when it is on plan would collide with `--income`,
which in this app means money coming *in*.

**A budget has no icon of its own, and the form does not ask for one.** The tile
and the ramp step both ride in on the category — `BudgetResponseDTO` carries the
category's `icon` and `color`, and a category with neither falls back to
`ICON_BY_CATEGORY_KIND.expense` and to its position in the ramp. Asking twice is
what would let one category read two ways depending on which screen you were on,
so the choice lives on `/categories` and nowhere else. That is also why the ramp
step is *stored* rather than counted: adding a budget above another one must not
repaint the bar under it.

`lib/format.ts` owns money formatting. The artboard's `F()` is
`'Rp' + Math.abs(n).toLocaleString('de-DE')` — Indonesian dot grouping, with the sign
carried separately as `+ ` / `− ` (U+2212 minus, not a hyphen). Always use the helper.

---

## 5. Icons

Lucide, 24×24, `stroke-width:2`, `stroke-linecap/linejoin:round`, on `currentColor`.
They ship as one sprite: `<IconSprite />` renders the `<symbol>` set once in the root
layout, and `<Icon name="wallet" />` renders `<svg><use href="#i-wallet" /></svg>`.

`IconName` is a union type — adding an icon means adding a symbol *and* the name. Never
paste raw `<path>` data into a screen.

**The sprite is the app's chrome; the catalogue is what a person may pick.** A wallet, a
category or a role can wear any Lucide icon, and 2,141 of them cannot ride in a sprite
inlined on every page. So they live in two static files under `public/icons/`, written
by `npm run icons` from `lucide-static` and committed:

- `lucide-<version>.svg` — every icon as a `<symbol>` (≈98 KB gzipped). `<Icon>` points
  `<use>` at it, so the browser fetches it the first time a catalogue icon is drawn and
  never again.
- `lucide-<version>.json` — `[name, tags]` rows (≈44 KB gzipped). `<IconChoiceField>`
  fetches it the first time its search box is used, never with the page, and matches a
  query against the name and the tags in the browser, drawing 60 results at most.

The version is in the file name because `next.config.ts` serves `/icons/*` immutable,
and `proxy.ts` leaves that path alone — a redirect to `/sign-in` is not a JSON index.

A catalogue icon is stored **with its prefix**, `lucide:piggy-bank`, and `IconKey` is
`IconName | CatalogueIconName`. The prefix is not decoration: the sprite's names were
coined here (`gear`, `cup`, `bag`), several collide with a Lucide icon that is a
different drawing, and a bare name must keep meaning the sprite for every row already
stored. The longest is 45 characters, inside the columns' `VARCHAR(50)`. Decorative icons get `aria-hidden`; an icon that
is the only content of a control needs an accessible name on the control.

---

## 6. Routes

```
(auth)/  sign-in · register · reset-password        no app shell
(app)/   layout = nav rail + AppHeader
         /dashboard
         /transactions  /budgets  /wallets  /categories  /recurring
         /goals  /insights  /reminders  /insights/export         export is a route handler
         /shared                                                 ?budget= picks one of several, ?month= an earlier month
         /users  /roles  /roles/new  /roles/[roleId]
         /audit  /audit/export                                   export is a route handler
         /settings
/        redirects to HOME_PATH (/dashboard)
```

The artboard's `auth` screen shows sign-in, register and reset side by side — that is a
canvas showcase, not a screen. It ships as three real routes; the card markup inside each
is copied exactly. The artboard's `mobile` screen (PWA phone frames) is not shipped:
Ledgerline is web-only.

Page title and subtitle come from `PAGE_META` in `lib/nav.ts`. A subtitle there is a
description, never a figure: the artboard's numbers used to be copied into that map,
which printed "184 entries this month" over an account that had none. A screen that
can count its own rows states them from the API instead, as `/dashboard` and
`/budgets` do. Each page renders `<AppScreen title subtitle>`, which draws the sticky
`<AppHeader>` and the content in one box — shared markup without a parallel-route
slot — and takes `isPreview` on a screen that is still the fixture.

---

## 7. Code quality — the build must stay SonarQube-clean

Non-negotiable, because these are the rules that actually get flagged:

- **No `any`**, no non-null `!`, no unchecked casts. Model the data with real types in
  `types/`. TypeScript runs `strict`.
- **No nested ternaries** (S3358). The artboard is full of them — unwind each into a
  small named helper or a lookup table (`const TONE_BY_STATUS = {...}`).
- **No duplicated blocks** (S4144, S1192). A repeated string literal becomes a constant;
  a repeated markup block becomes a component. Stat cards, filter bars, pagination bars
  and progress rows repeat across five screens each — build them once.
- **Cognitive complexity ≤ 15** per function (S3776). Split long page components into
  named section components rather than one giant JSX return.
- **Every `.map()` needs a stable `key`** — a domain id, not the array index.
- **Accessibility is a Sonar rule too**: every `<button>` gets an explicit `type`, every
  form control gets a real `<label htmlFor>`, tables use `<th scope>`, icon-only buttons
  get `aria-label`, popovers get `aria-expanded`/`aria-controls`, dialogs get
  `role="dialog" aria-modal`. Interactive things are `<button>`/`<a>` — never a
  `<div onClick>`.
- **No dead code**: no unused imports, variables, parameters, or commented-out blocks.
- **No magic numbers in logic**. Layout numbers belong in Tailwind/`globals.css`;
  business numbers belong in a named constant.
- Prefer `readonly` arrays and `as const` for fixtures so nothing mutates them.

Before declaring work done: `npm run lint` and `npx tsc --noEmit` must both be clean, and
`npm run build` must succeed.

---

## 8. Motion and accessibility

The artboard defines the motion vocabulary — port it into `globals.css` as-is: panels
rise (`m-pop`, 0.5s, `cubic-bezier(.22,1,.36,1)`, staggered 0.06s per card), bars grow
from the bottom, progress tracks fill from the left, overlays slide in, buttons lift 1px
on hover and settle to `scale(.975)` on press.

**Every fill grows; none of them snap.** `animate-grow-x` is the one way a track fills,
so it belongs to the primitive rather than the screen: `<ProgressTrack>` carries it, and
`<StackedBar>` wraps its shares in a single element that carries it, so the whole ribbon
wipes in from the left as one. Animating each share on its own does not work — a
transform leaves the laid-out width behind, so the shares would grow in place and the
empty rail would stripe through between them. A hand-rolled `.track` + `.track-fill`
pair is therefore always a bug: it loses the animation and duplicates the primitive.
Use `<ProgressTrack>` and override the height with a `h-*` utility, which wins over the
components layer.

**Entrance animations fill `backwards`, never `both`.** A held final `transform` keeps the
panel a stacking context for good, and every menu opened inside it is then painted under
the panels that follow.

**A line is a monotone spline** (`lib/curve.ts`): it never passes above or below the two
periods it joins, so the curve cannot draw money that was not there.

Figures roll, the theme opens as a circle from its button, and a sheet plays itself out
after React has removed it (`lib/motion.ts`). Cards that lift and glow wear `.panel-live`;
a menu hung from a button that may wrap spans its panel on a phone (`sm:relative` on the
trigger, `relative` on the panel) instead of the button.

The aura drifts on transforms alone. From a screen's third section down, panels arrive
with the scroll (`animation-timeline: view()`), and the header's rule draws how far down
the reader is. Both sit behind `@supports` and `prefers-reduced-motion: no-preference`.

**Below `lg` most of this is off**, in the block near the end of `globals.css`: the header is
opaque instead of blurred, the aura holds still, panels fade instead of rising and nothing is
tied to the scroll. The drifting aura alone made a phone redraw its whole screen sixty times a
second with nobody touching it. A new effect that loops, blurs, or animates on scroll needs an
entry there.

**The floor is Safari 15.4** (`browserslist` in `package.json`): an iPhone 7 stops at iOS 15.8.
That list is what makes Next compile the JavaScript down; without it one unknown keyword stops
every script on the page. For the CSS, `scripts/postcss-legacy-alpha.cjs` turns each
`color-mix(in srgb, <colour> N%, transparent)` into `rgb(… / N%)` at build, so keep writing the
mix. What it cannot rewrite — a mix of `currentColor`, or of two solid colours — needs a plain
value first and the mix inside `@supports`, and so does anything newer than 15.4: `lh`, `cqi`,
`overflow: clip` where the layout depends on it. A colour set from a `style` attribute must
set its `-rgb` channels too, as `hueStyle` and `tintStyle` do.

**Screens change with a CSS animation, never React's `<ViewTransition>`.** WebKit 27 crashed
the tab on navigations that ran one. Only `revealTheme` still calls `startViewTransition`.

**A tap is answered before the API is.** `app/(app)/loading.tsx` draws `<ScreenSkeleton>`,
which is prefetched with every link. The bell streams into the header on its own, so no screen
waits for the reminders.

The whole set is disabled under `@media (prefers-reduced-motion: reduce)` — that block is
copied from the artboard and must not be dropped.

Focus is never the browser default:
`:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }`.
The `.input` focus ring is the accent border plus a 3px accent-18% halo, per the artboard.
