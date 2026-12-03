# Site design

How the site looks and why, for anyone building or changing a page in `client/`. The game board
follows the colour and type rules here but keeps its own layout (see [Exceptions](#exceptions)).

The design is ported from throneteki's redesign and re-themed for KeyForge. The look was chosen
from mockups ("Æmber v2", in dark and light).

## The idea

The site is the Crucible lit by Æmber: pages sit on frames ruled in Æmber over a deep blue-black
surface, lit from above. The theme comes from a few larger pieces:

-   the **frame**, a fine Æmber rule with a cut Æmber gem at each corner
-   the **section rail**, where a page's sections sit on an Æmber rule and the current one is marked
    with a gem
-   **Marcellus SC** headings, in Æmber within a page
-   **game vocabulary**, such as the turn track (Forge, Choose, Main, Ready, Draw) on the board

Everything you click or type into stays plain and familiar: ordinary switches, solid buttons and
standard fields. Ornament goes on structure, never on controls.

## Avoid

These make the site look like a generic template, or like another game. Don't use them:

-   hanging flags or banners for navigation (that is throneteki's look, not ours)
-   a coloured bar down the side of a box, row, notice or selected item
-   a gradient that fades out behind a selected item
-   a line that trails off after a heading
-   a box around every group of settings; rows are ruled, not boxed
-   rounded cards with a drop shadow as the default container
-   small capitalised labels above headings
-   solid coloured title bars across the top of a panel, as the old site did
-   light Bootstrap alert colours (pale green, pale cyan) on the dark site
-   custom-styled switches, checkboxes or buttons

## Tokens

The site's CSS is in [client/styles/](../client/styles/). The tokens are in `theme.css` and
`tokens.css`. Each one names a role, not a colour: `@theme inline` in `theme.css` maps the class
names (`text-gold`, `bg-panel`) to variables, and the theme blocks (`.dark` and `.light`) set their
values, along with HeroUI 3's (`--accent`, `--field-*`, `--focus`, `--link`). Both blocks have the
same names, so components never change with the theme. Players pick the theme under Profile,
Appearance (dark, light or their device's); it is kept on the device.

The light theme is parchment: frames and panels are cream, text is a dark ink and Æmber darkens to
`#9a5c08` so it reads on them.

Behind every page is the `site-bg` utility: the theme's base colour, a faint Æmber glow from the
top and darker edges. No pattern: a repeating motif behind the frames is too busy. It is drawn in
CSS from the `--site-*` tokens, so it follows the theme; there is no background image. During a
game the player's chosen board background replaces it. The game board's surface is always dark
(`data-board-surface`).

Use the token names in class lists. Don't use raw hex values, `white` or `black` tints, or
Tailwind's default palette in components: they only suit one theme. Shadows can stay black, as
they read as shadows on light and dark alike.

### Colour

| Token          | Dark                        | Light                    | Use                                                            |
| -------------- | --------------------------- | ------------------------ | -------------------------------------------------------------- |
| `bg`           | `#0c0f16`                   | `#f2ece0`                | The page surface                                               |
| `accent`       | `#f0a830`                   | `#9a5c08`                | The one accent: primary buttons, switches and checkboxes on    |
| `accent-fg`    | `#1b1204`                   | `#ffffff`                | Text on `accent`                                               |
| `gold`         | `#f0a830`                   | `#8f5507`                | Nav links, headings within a page, links, focus                |
| `gold-line`    | `rgba(240, 168, 48, 0.40)`  | `rgba(154, 92, 8, 0.42)` | The frame rule, section rail, table header rule, save bar rule |
| `gold-hair`    | `rgba(240, 168, 48, 0.16)`  | `rgba(154, 92, 8, 0.18)` | Rules between rows                                             |
| `gem-hi`       | `#ffe4a6`                   | `#f6cf7e`                | The gem's lit facet                                            |
| `gem-light`    | `#f8c55e`                   | `#e3a131`                | The gem's upper facet                                          |
| `gem-mid`      | `#f0a830`                   | `#c07a0e`                | The gem's side facets                                          |
| `gem-dark`     | `#b06a0c`                   | `#7c4a05`                | The gem's shaded facets                                        |
| `ink`          | `#ece8df`                   | `#221f19`                | Text                                                           |
| `ink-dim`      | `#aaa596`                   | `#555046`                | Descriptions, labels, table headers                            |
| `ink-faint`    | `#88837a`                   | `#6a6458`                | Hints under a setting, placeholders, quiet status text         |
| `frame`        | `rgba(15, 18, 27, 0.92)`    | `#fbf7ee`                | The frame's fill                                               |
| `panel`        | `#0c0e15`                   | `#fbf7ee`                | Panels over the game board, at 90% to 95% (`bg-panel/95`)      |
| `well`         | `rgba(255, 255, 255, 0.05)` | `rgba(0, 0, 0, 0.04)`    | Fields                                                         |
| `quiet`        | `rgba(255, 255, 255, 0.07)` | `rgba(0, 0, 0, 0.05)`    | Quiet buttons, hover on rows                                   |
| `quiet-hover`  | `rgba(255, 255, 255, 0.12)` | `rgba(0, 0, 0, 0.09)`    | Quiet buttons under the pointer                                |
| `edge`         | `rgba(255, 255, 255, 0.14)` | `rgba(0, 0, 0, 0.14)`    | Neutral borders on quiet buttons, tabs and badges              |
| `action`       | `#f0a830`                   | `#9a5c08`                | Game actions: their outline (see Buttons)                      |
| `action-wash`  | `rgba(240, 168, 48, 0.16)`  | `rgba(154, 92, 8, 0.12)` | Game actions under the pointer                                 |
| `select`       | `#f0a830`                   | `#f0a830`                | The ring round a card that can be chosen (always on the board) |
| `selected`     | `#f4f1ea`                   | `#f4f1ea`                | The ring round a chosen card (always on the board)             |
| `danger`       | `#e57a72`                   | `#b3392d`                | Danger text and destructive text actions                       |
| `danger-solid` | `#c0392b`                   | `#c0392b`                | A destructive button in a confirm dialog                       |
| `warning`      | `#e8b341`                   | `#94600a`                | Unsaved changes, warnings                                      |
| `success`      | `#5fa777`                   | `#2f7a48`                | Confirmation text                                              |
| `first-player` | `#e0a526`                   | `#e0a526`                | The first player's avatar ring                                 |

Æmber is the only accent. The old blue primary colour and the green and orange image buttons are
retired. Things that need telling apart differ in weight, not hue: a solid Æmber primary button
beside an outlined game action, a breathing Æmber ring round a card you can choose beside a bright
`selected` ring round a chosen one.

`accent`, `action` and `select` are the same Æmber in the dark theme, but are their own tokens so
a theme can set them apart.

### Game content colours

These are for game content only: cards, houses, decks, keys and stats. Don't use them for interface
states.

-   **Æmber** `#f0a830`: Æmber counts and the Æmber pip, in every theme.
-   **Keys:** yellow `#f2c230`, red `#e0533f`, blue `#3f8fe0`. A forged key is filled; an unforged
    key is an outline in `ink-faint`.
-   **Houses:** each house's colour, as on its icon.

### The gem

The gem is a pointy-topped hexagon cut into six facets, lit from the top right: `gem-hi` top right,
`gem-light` top left, `gem-mid` on the left and bottom left, `gem-dark` on the right and bottom
right. In the dark theme it glows (`drop-shadow(0 0 5px` Æmber at 55%`)`); in the light theme it
gets a small shadow instead. It is drawn by `<Gem size>` in
[client/Components/Site/](../client/Components/Site/) and is used:

-   at the four corners of a frame (16px, centred on the corner of the inset rule)
-   under the current section on the section rail (14px, sitting on the rule)
-   under the current step of the turn track on the board (10px)
-   as the Æmber pip beside Æmber counts (16px)

Don't use it as a bullet, a decoration on buttons, or anywhere else.

### Type

Three faces, all bundled in `client/assets/fonts`:

-   **Marcellus SC** for page titles, group headings, section labels, turn steps, table headers and
    dialog titles. It is small capitals already: write labels in title case, never all capitals,
    and never use it for body text or buttons.
-   **Inter** for everything else.
-   **Bombardier** stays for the large stat digits on the board.

| Class       | Size / line height  | Use                                      |
| ----------- | ------------------- | ---------------------------------------- |
| `text-xs`   | 0.75rem / 1.1rem    | Badges, timestamps                       |
| `text-sm`   | 0.85rem / 1.3125rem | Descriptions, hints, labels, table text  |
| `text-base` | 0.9375rem / 1.45rem | Body text, setting names, buttons        |
| `text-lg`   | 1.08rem / 1.4rem    | Group headings (Marcellus SC, `gold`)    |
| `text-xl`   | 1.25rem / 1.3rem    | Dialog titles                            |
| `text-2xl`  | 1.6rem / 1.2rem     | Page titles (Marcellus SC, `ink`)        |
| `text-3xl`  | 1.95rem / 1.15rem   | Large stats and the occasional hero line |

Use only the classes in this table. HeroUI 3 components use the same Tailwind sizes, so they match.

Keep running text to about 70 characters wide (`max-w-prose`). Give headings `text-balance`, and
use `tabular-nums` where numbers line up in a column.

Every string a player can read goes through `t()` and is translated into every locale in
`client/locales/`.

### Shape and space

Sizes here are given in px at the 16px root. Write them in rem.

-   **Radius:** `rounded` (4px) for buttons, fields and quiet surfaces. Frames and panels are square.
    Switches and avatars are round. Don't use other radii.
-   **Frame padding:** 32px across and 30px down (22px across at phone width).
-   **Space between groups:** 30px. Between a group heading and its rows: 10px.
-   **Rows:** 12px top and bottom, with a `gold-hair` rule between rows and above the first.
-   **Page widths:** `narrow` 440px (login and other single forms), `normal` 940px (most pages),
    `wide` the full container (the deck list, game lists and admin tables).

## Components

The shared components live in [client/Components/Site/](../client/Components/Site/). Build pages
from these rather than styling containers by hand.

### Page

`<Page size='narrow' | 'normal' | 'wide'>`. Centres the content at its width over the background.

### Frame

`<Frame title description actions footer>`. This is the one container. It is the `frame` fill with
a `gold-line` rule inset 6px and a gem at each corner.

-   `title` is Marcellus SC `text-2xl`, left aligned. `description` is one sentence in `text-sm`
    `ink-dim` underneath it.
-   `actions` sit to the right of the title: at most one primary button, plus quiet buttons.
-   `footer` sits below a `gold-line` rule. The save bar goes here.

Don't nest a frame inside a frame. Inside a frame, use groups.

### Admin page

`<AdminPage section title description actions footer>` wraps every admin screen. It puts the section
rail for the admin sections the user can see above a wide frame, and hides the rail when there is
only one section. Admin lists are ruled rows, not tables, with the item's state as tags and its row
actions on the right.

### Section rail

`<SectionRail items current>`. Use it for pages with sections, such as the profile or the admin
area. It goes above a frame.

-   The section names sit in a row on a 1px `gold-line` rule, in Marcellus SC `text-base`.
-   Sections that aren't current are `ink-dim`. The current one is `ink`, with a 2px `gold` line
    along the rule under it and a gem centred on the rule.
-   Each section is a real link with its own address (`/profile/gameplay`). It marks the current one
    with `aria-current='page'`.
-   A section with unsaved changes shows a small `warning` dot after its label.
-   At phone width the row scrolls sideways and keeps the current section in view.

### Group

`<Group title description>`. A Marcellus SC `text-lg` heading in `gold`, an optional `text-sm`
`ink-faint` description, then the content. There is no box around it.

### Setting row

`<SettingRow label hint control>`. The name in `text-base` `ink`, an optional hint underneath it in
`text-sm` `ink-faint`, and the control on the right. Rows stack with `gold-hair` rules between them.
The whole row is the control's label, so clicking anywhere on it toggles the switch.

### Choice tiles

For a choice between a few named options that read better side by side, such as card size or
background, use `RadioField` with a `RadioOption` per tile. Tiles have a `gold-hair` border and a
4px radius, and the selected one gets a `gold` border on the `quiet` fill. Put a preview of the
choice next to them when there is room.

### Switch

`<Toggle>` for a switch with a label, or `<SettingSwitch>` inside a setting row. Both wrap HeroUI's
`Switch` at size `sm` in the accent. Leave its shape alone.

### Turn track

`<TurnTrack phase>` shows the steps of a turn: Forge, Choose, Main, Ready, Draw (the server's
`key`, `house`, `main`, `ready` and `draw` phases). Step names are Marcellus SC `text-sm`; past and
future steps are `ink-faint`, the current one `ink` with a gem under it. It runs along the top of
the board's prompt.

### Buttons

HeroUI `Button`, with the font and size from the theme and a 4px radius.

| Kind        | Props                                     | Use                                                |
| ----------- | ----------------------------------------- | -------------------------------------------------- |
| Primary     | `variant='primary'`                       | The one main action in a view: Save, Login, Import |
| Quiet       | `variant='tertiary'`                      | Everything else: Discard, Cancel                   |
| Danger text | `variant='ghost' className='text-danger'` | Destructive actions in a row: Unblock, Remove      |
| Danger      | `variant='danger'`                        | Confirming a destructive action, in a dialog only  |
| Game action | `<GameActionButton>`                      | Acting in a game: prompt choices, Join, Start      |
| Game exit   | `<GameActionButton quiet>`                | A way out of a game choice: Cancel, Pass, Watch    |

Site controls (saving, settings, forms, admin) use the ordinary buttons, the primary one solid
Æmber. Actions taken in a game, on the board and in the lobby, use `GameActionButton`: an `action`
outline on a `panel` fill, washed with `action-wash` under the pointer, in normal case. Over card
art a solid block of colour competes with the cards, so game actions are outlined.

Use one primary button per view. Icons on buttons are optional, and an icon-only button needs an
`aria-label`. Use the site's `Button.jsx` for a button with a `title`: HeroUI's drops it.

### Fields

`<Field>`, `<TextAreaField>`, `<SelectField>`, `<ComboField>` and `<RadioField>`, which put HeroUI's
`TextField`, `Select`, `ComboBox` and `RadioGroup` together with a label above. The field is the
`well` fill with a faint border, and the border turns `gold-line` while you type. Errors go under
the field in `text-sm` `danger`.

### Notice

`<Notice kind='info' | 'success' | 'warning' | 'error'>`. A seal (a round `gold-line` ring) holds
an icon, with the message beside it in `text-sm` `ink-dim`. It has no box and no coloured fill.
Outside a frame, straight on the background, pass `isBoxed` so it gets the `frame` fill and a
`gold-line` border.

| Kind      | Icon        | Icon colour |
| --------- | ----------- | ----------- |
| `info`    | info circle | `gold`      |
| `success` | check       | `gold`      |
| `warning` | triangle    | `warning`   |
| `error`   | exclamation | `danger`    |

The icons are plain Font Awesome icons. House icons mean something in the game, so don't use them
for site messages.

### Tag

`<Tag tone>` labels a row's state: Private, Alliance, Has errors. It is `text-xs` with a thin
border and no fill: `gold-hair` and `ink-faint` by default, or `warning` and `danger` tones for
states that need attention. Use it in place of HeroUI `Chip`.

### Save bar

`<SaveBar status dirty onDiscard>`, for forms that save together. It goes in the frame's footer:
status text on the left, then Discard (quiet) and Save changes (primary). The status reads "No
unsaved changes" in `ink-faint`, "You have unsaved changes" in `warning`, or names the sections with
errors in `danger`. Both buttons are disabled until something changes. Sections that save straight
away, such as Sessions and Block list, have no save bar.

### Tables

HeroUI `Table` with `variant='secondary'`; the theme CSS makes it rules only: Marcellus SC
`text-sm` `ink-dim` headers above a `gold-line` rule, and `gold-hair` rules between rows. No fills,
stripes or boxes. Row actions go in the last column, aligned right. Wide tables scroll sideways
inside their own container.

A list people use on their phones (decks, games, matches) shouldn't be a shrunken table. Pass the
table a `renderCard` so each row becomes a ruled card below 640px: the deck's Archon card or
identity on the left, the name in `ink`, its houses and set in `ink-dim`, then its record and dates
in `text-xs` `ink-faint`. The name is a button stretched over the card, so tapping anywhere opens
it; checkboxes and toggles sit above it with `relative z-10`.

### Long text

Wrap help and policy text (About, How to play, Privacy) in `<div className='prose-site'>` inside a
frame, and write plain `h2`, `h3`, `p`, `ul` and `code` with no classes. Section headings are
Marcellus SC `text-lg` `gold` over a `gold-hair` rule, lines stop at about 72 characters, and links
are `gold` and underlined.

### Pagination and avatars

`<Pager page total onChange>` for paging through a list, and `<UserAvatar username>` for a player's
avatar (the first letter of their name shows until the image loads).

### Empty, loading and error states

-   **Empty:** one sentence in `text-sm` `ink-dim`, centred where the content would be, saying what
    will appear and how to add the first one.
-   **Loading:** `LoadingSpinner`, centred, in the same place.
-   **Error:** a `Notice` with `kind='error'` that says what went wrong and what to do.

### Chat

`<ChatArea>` holds the lobby chat, the game chat and the pending game chat. It stays scrolled to
the newest message. Once you scroll up, a round pill on the `panel` fill with a `gold-line` border
appears above the input, reading "3 new messages" or "Jump to latest". Messages are lines, not
bubbles: avatar, name in `ink`, then the text. Your own lines get a faint tint.

### Dialogs

`<Dialog title footer>` (HeroUI's `Modal`), styled like a frame (rule and gem corners), with a
Marcellus SC `text-xl` title. `<ConfirmDialog>` covers yes/no questions; pass `isDestructive` when
confirming deletes something, so the confirm button is `danger`. Put the primary or danger action
last.

## Phone width

Every page works at 390px wide:

-   The section rail scrolls sideways, and the current section stays in view.
-   Setting rows keep the control on the right, and hints wrap.
-   The save bar's status text takes its own line above the buttons.
-   Tables scroll sideways inside their own container, or become cards. The page never does.

## Accessibility

-   Focus is a 2px `gold` outline, offset 2px or 3px, on everything you can focus.
-   Text in `ink` and `ink-dim` meets 4.5:1 on the frame fill in both themes. `ink-faint` is for
    hints and secondary text only.
-   Every control has a visible or `aria-label` label.
-   Keys and Æmber have text equivalents (`aria-label`, such as "Red key forged").
-   Transitions are short (150ms to 180ms) and turn off under `prefers-reduced-motion`.

## Exceptions

-   **Game board:** uses the colours, type and buttons here, with its own layout, card piles and
    prompts. Frames and the section rail aren't used on the board.
    -   **Surface and panels.** The surface (the table, cards, play areas and the overlays drawn over
        them) is always dark: it carries `data-board-surface`, which sets the dark theme's values
        whatever the site's theme is. The panels round it (the prompt, the stats bars, pile sheets,
        menus, the game log and chat) follow the site's theme.
    -   **Panels.** They sit over the cards, so they use the `panel` fill at 90% to 95% with a
        `gold-line` border instead of a frame, and are square.
    -   **Titles.** Panel and sheet titles, turn steps and overlay headings are Marcellus SC in
        `gold`. Pile titles name the whole pile and its owner: "test1's archives".
    -   **Card states.** A card you can choose has a breathing `select` ring, and a chosen card a
        `selected` ring. The rings for game states (stunned, warded, exhausted and so on) keep their
        own colours, as do counters and tokens, which are game content.
    -   **The creature line keeps its order.** Flanks and neighbours depend on it, so a crowded line
        shrinks, then overlaps, then scrolls sideways. It never wraps onto a second row.
    -   **Type and scale.** The board has its own, tighter type steps set by its `hud-text` and
        `hud-zoom` classes, and the interface is scaled to the screen (`--ui-scale`, `--text-scale`).
    -   **Motion.** Cards moving, turning and landing are animated longer than the site's 150ms to
        180ms. They follow the board's animation setting and stop under `prefers-reduced-motion`.
-   **The Archon's Chronicle:** keeps its own card styling.
-   **Card images:** shown as printed, with no frames or effects added.

## Checking a change

Compare before and after screenshots at 1440px and 390px, in the dark and light themes, for every
page a design change touches.
