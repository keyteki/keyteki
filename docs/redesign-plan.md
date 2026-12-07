# Redesign: plan

Port throneteki's site and game board redesign to keyteki, re-themed for KeyForge as described in
[design.md](design.md). The goals are a KeyForge look across the site and a game board that works on
every screen, phones included.

The source is throneteki's `3fec3a20a` ("Redesign the site and game board", #3845) and the fixes
after it (#3846, #3847, #3848), with its `docs/design.md` and `docs/adaptive-board-plan.md`. Read
the matching part of `adaptive-board-plan.md` before each board phase: it records why each decision
was made.

-   Branch: `feat/redesign`, one long-lived branch for the whole port.
-   Tick items off as they land. After each phase, check every item in it against the code before
    calling the phase done.

## Decisions

| Date       | Decision                                                                                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-03 | The look is "Æmber v2": Æmber on deep blue-black, gem corners, section names on a rail. No hanging flags or banners.                                                                                                                                         |
| 2026-12-03 | Dark and light themes both ship.                                                                                                                                                                                                                             |
| 2026-12-03 | Every new string is translated into every locale in `client/locales/`.                                                                                                                                                                                       |
| 2026-12-03 | One branch for the whole port.                                                                                                                                                                                                                               |
| 2026-12-03 | Replace react-dnd 16.0.1 (last published 2022) with `@dnd-kit/core` 6.x, as throneteki uses, so its drag code ports.                                                                                                                                         |
| 2026-12-03 | Port only throneteki's adaptive board. Its classic board is gone, and no `Classic/` folder is made here.                                                                                                                                                     |
| 2026-12-03 | No melee: seat order, follow-the-action and the two-row table are not ported.                                                                                                                                                                                |
| 2026-12-03 | The creature line never wraps (flank order matters): it shrinks, then overlaps, then scrolls sideways.                                                                                                                                                       |
| 2026-12-03 | The prompt sits where throneteki's ended up: docked under our bar (narrow), a column (short), a panel (wide). Not the midline. On `wide` the panel stays on the right, where players know it, at the foot of our play area; the chat is throneteki's drawer. |

## Differences from throneteki

-   **State:** keyteki uses RTK slices and RTK Query (`client/redux/`); throneteki uses classic
    reducers. Components come across with their selectors and dispatches rewritten. `flip.js` and the
    game middleware hook into `socket-middleware.js`.
-   **i18n:** throneteki has none. Every ported string goes through `t()`.
-   **HeroUI:** keyteki is on `3.0.0-beta.8`, throneteki on `3.2.7`.
-   **State sync:** keyteki sends one `gamestate` event for both whole states and deltas; phase 3
    splits them as throneteki does (`gamestate`, `gamestatediff`, `resync`).
-   **Turn phases:** keyteki's phases are `setup`, `key`, `house`, `main`, `ready` and `draw`, sent
    as `currentPhase` since phase 3.

## Board mapping

| Throneteki                                       | Keyteki                                              |
| ------------------------------------------------ | ---------------------------------------------------- |
| Plot, faction and agenda stack (left)            | Identity card, active house, prophecies, tide        |
| Pile cluster: deck, discard, dead, shadows, OOG  | Deck, discard, archives, purged                      |
| Character row, location row                      | Creature line (order kept), artifact row             |
| Midline scoreboard: avatar, power, gold          | Avatar, Æmber (with the gem), keys, key cost, chains |
| Phase track (seven phases)                       | Turn track: Forge, Choose, Main, Ready, Draw         |
| Plot selection carousel                          | House choice as large house chips                    |
| Initiative, claim and reserve badges on the plot | Not needed                                           |

Keyteki-only parts that need adaptive versions: `HouseSelect`, `Keys`, `IdentityCard`,
`ReferenceCardPane`, `CardMenu`, `AbilityTargeting`, `OptionsSelect`, `TimeLimitClock`.

## Phases

### Phase 0: foundations

-   [x] Bump `@heroui/react` and `@heroui/styles` to 3.2.7 (with their peer dependencies). Every
        component and subcomponent keyteki imports still exists.
-   [x] Oxanium and Inter from `@fontsource-variable/oxanium` and `@fontsource-variable/inter`
        (OFL), replacing the Noto Sans import from Google Fonts.
-   [x] `client/styles/`: `theme.css`, `tokens.css` (dark and light), `site.css`, the `site-bg`
        utility, and `client/tailwind-plugin.js` for the board's `hud-text` and `hud-zoom`. The
        legacy theme blocks in `tailwind.css` no longer set the variables the tokens own.
-   [x] Theme choice: dark and light already switch on `<html>` and are kept on the device. A
        "device" option and the Appearance section come with phase 2.
-   [x] `client/Components/Site/`: `Gem`, `Page`, `Frame`, `SectionRail`, `Group`, `SettingRow`,
        `SettingSwitch`, `Toggle`, `Field`, `TextAreaField`, `SelectField`, `ComboField`,
        `RadioField`, `Notice`, `Tag`, `SaveBar`, `Dialog`, `ConfirmDialog`, `Button`,
        `GameActionButton`, `PendingButton`, `Pager`, `UserAvatar`, `LoadingSpinner`,
        `ErrorMessage`, `TurnTrack`. Their strings are translated into every locale.
-   [x] `/dev/site` (development builds only) shows every shared component, for screenshots.
-   [x] `test/client/sitePalette.spec.js` keeps raw colours and off-palette classes out of the
        shared components.
-   [ ] `ChatArea` moves to phase 1 with the lobby chat, and `FullscreenButton` to phase 7 with
        the board navbar.
-   [ ] Retire `Panel`, `AlertPanel` and the old `Modal` once nothing uses them. After phase 2 only
        the board and the abandoned Matches page use `Panel`, and nothing uses `Modal`; `AlertPanel`
        and `ApiStatus` are thin wrappers over `Notice` for now and need doing properly.

### Phase 1: site pages

-   [x] Navbar and footer in the new look.
-   [x] Every page on `Page` and `Frame`: lobby, decks, deck view and import, Alliance builder,
        tournament lobby, stats, login, register, password pages, about, how to play, privacy,
        Patreon, security, block list, not found.
-   [x] Admin pages under `AdminPage` with the section rail.
-   [x] Decks and games lists become cards below 640px.
-   [x] Long-text pages in `prose-site`.
-   [x] Lobby fixes from #3846: spinner on game buttons until the server answers, refusals shown in
        the games list, removed games cleared, full screen button only where it works, long links
        wrap.

### Phase 2: profile

-   [x] Sections at `/profile/<section>` (Account, Integrations, Gameplay, Appearance), one form with
        a save bar and Discard. The section rail marks sections with unsaved changes or errors.
-   [x] Ask for the current password only when the email or password changes.
-   [x] Card size and background as choice tiles with previews. The theme gets a "Match my device"
        option.
-   [x] Custom board backgrounds: a `UserBackgrounds` migration (node-pg-migrate) and regenerated
        `schema.sql`, `/api/backgrounds/<token>`, resized and re-encoded in the browser, rate limited.
        Backgrounds uploaded before this stay as PNG files under `public/img/bgs` until replaced or
        removed.

### Phase 3: board groundwork

-   [x] Replace react-dnd with `@dnd-kit/core`: `Droppable`, `Card`, `MovablePanel`, the drag
        sensors, `HoldTouchSensor`, `DropZoneTracker`, `dragStore`. The carried card is a copy of
        the one picked up, at its size. The drop rules are in `dropTargets.js`, and the board sends
        the drop.
-   [x] `/dev/board?fixture=<name>` (dev builds only) renders the real `GameBoard` against a store of
        its own. `npm run board:fixtures` plays `test/tools/board-scenarios.js` with the scenario
        runner and saves what test0 is sent to `client/dev/boardFixtures.json`. The
        `npm run board:shots` script shoots every fixture at phone, phone landscape, tablet and
        desktop sizes, dark and light, into `testoutput/board-shots/`, and reports scrolling and page
        errors.
-   [x] Hover store, memoised cards, pointer-driven panel dragging. Panels open next to their pile.
-   [x] The game node sends `gamestate` once and `gamestatediff` after, with new chat appended. The
        client patches inside immer, so unchanged cards keep their identity, and asks for a
        `resync` when a patch fails.
-   [x] Send `currentPhase` in the game state.
-   [x] Interface size (small, normal, large) in Appearance, kept on the device like the theme. It
        scales the board's prompt, player bars and chat.
-   Not done here: throneteki dropped image preloading (its R268: the image host serves them).
    Keyteki draws counters into the card image, so they already scale with the card. Fitting the
    card and interface sizes to the screen needs `useBoardLayout`, so it comes with phase 5.

### Phase 4: board motion

-   [x] `flip.js` card flights between zones, carried cards at their picked-up size, slap landings.
        Cards shift, fly between zones (as a copy above the board where it clips them), slap into
        the play area, shrink into the pile counter they go to and grow out of the one they come
        from. Draws come from the owner's deck. A dropped card waits where it was let go until the
        server answers, or flies back after 1.5s. Exhausting and readying turn the card. The
        middleware measures the board before each state and the board plays the moves after it.
-   [x] Shuffle, counter pops and count-up, animated card rings. The server counts
        `deckShuffles`, and the draw counter shakes when it goes up. Æmber, chains, key cost and pile
        counts pop when they change, Æmber and chains float the change, and a pile that appears
        counts up. A forged key pops. Card tokens are drawn on the card, so the card pulses when
        they change. Selectable cards breathe in step and new cards flash their ring.
-   [x] Animation setting in Appearance, kept on the device. Reduced motion turns it off.
-   Not done here: pile depth needs the piles to be stacks of cards, so it comes with the pile
    cluster in phase 5, as does widening the slap to the piles.

### Phase 4b: mock board, server waits and connection

-   [x] `/dev/board` as throneteki's `MockBoard`: a movable controls panel, with its choices in the
        address (`fixture`, `manual`, `spectate`, `long`, `lag`, and `panel=0` to hide it). A mock
        server in `client/dev/mockActions.js` changes the state for either player, and every change
        goes through the board's game channel, so it animates: draw, play a creature, artifact,
        action or upgrade, discard, archive, purge, destroy, reap, fight, exhaust and ready, stun,
        capture, Æmber, forge, chains, shuffle, choose a house, pass the turn, win and lose, chat.
        Drops land where the server would put them, in manual mode or not. Lag delays every answer,
        and "Lose connection" retries as the socket does.
-   [x] Predictions (`predictions.js`, `serverWait.js`, `gameChannel.js`): a clicked card is pressed,
        and a selection, chat line or option shows before the server answers; a prompt button spins
        until handled; "Waiting for the server…" shows after 3 seconds. The game node answers each
        message with the count handled from that socket, sends each prompt's `promptId`, and ignores
        card clicks and drops from a prompt that has closed. Plain card choices send `selectToggle`,
        so the client knows a click only toggles the card.
-   [x] `ConnectionLost`: why the connection dropped, a countdown to the next try, Reconnect now and
        Go to home page. The game socket now retries without a limit, up to 10 seconds apart.
-   [x] `test/client/boardPalette.spec.js` keeps off-palette classes off the board. Card names in the
        log are gold, as in throneteki, not green.

### Phase 5: adaptive layout

-   [x] `useBoardLayout` and `adaptiveScale` with the narrow, short and wide modes and hysteresis,
        frozen while a text box has focus. Specs for `adaptiveScale`. The mode comes from the whole
        board, and the scales are fitted to its card area, so the bars and columns need no budget.
        Cards take `--fit` from the area they are in (`--card-fit`, `--pile-fit`, `--hand-fit`), the
        card size setting multiplying in; away from the board the size classes apply as before.
-   [x] Identity stack (left) and pile cluster (right) at the pile scale, with caption plates.
        Pile depth, and cards slapping onto the piles (`slapsInto` in `tableFeel.js`). The piles
        are `CardPileLink`'s `stack` variant, so their popups, drops and flights are unchanged.
        Purged shows when it holds cards or while a card is carried. Piles are drawn at card size
        on `wide`.
-   [x] Creature line fitted without wrapping (shrink, overlap, scroll), the artifact row, both play
        areas at the same scale. A row overlaps down to 40% of each card showing, then scrolls.
        Creatures and artifacts share a line on `short`.
-   [x] Our hand as a tray, the opponent's hand as a back with its count that fans out over their
        board when tapped, shown or selectable (`HandFan`). The tray is a row under our board on
        `narrow` and part of our strip elsewhere; it squishes to the width it has.
-   [x] Card images: an outline of the card while loading, and a face that says it loads slowly or
        failed (`CardSkeleton`, `CardFallback`). Built into `CardImage`, for images and for cards
        drawn on a canvas, whose tokens still show over the fallback.
-   [x] The navbar hidden on phones, safe-area padding, no overscroll. The page never scrolls.
        `npm run board:shots` finds nothing scrolling but the chat on any fixture or size.
-   Until phase 6 the prompt keeps its look: in the side panel on `wide`, a column on `short` and
    docked under our bar on `narrow`, with the prophecies, tide and token cards above it. Until
    phase 7 the chat on phones is a plain panel over the board, closed at first, opened from our
    bar.

### Phase 6: prompt and scoreboard

-   [x] `usePromptActions` from `ActivePlayerPrompt`: localised text and buttons, the press guard
        after buttons change, the "Game Won" and force-pass holds, lookups and targeting.
        `ActivePlayerPrompt`, `HouseSelect` and `OptionsSelect` are gone.
-   [x] `PromptBar` in the dock (narrow), column (short) and panel (wide), with the turn track along
        its top. As throneteki's, the dock has a fixed height (track, one line of text that rolls
        through longer text, one row of options), so the board never resizes with the prompt:
        more options, the house choice and lookups spill up over the board, and tapping the bar
        folds them back to "Tap to see the n options". The column and panel show chips in up to
        two rows, then "More", which opens the rest (and lookups, in the column) in a bottom panel.
        While cards are chosen the bar glows and counts them. Dev board fixtures `house`, `lookup`
        and `pick-house`. On `wide` the panel floats at the foot of our play area on the right, and
        both players' rows leave room for it.
-   [x] House choices sit in one row up to three, 2×2 for four, then three a row. Options that
        don't fit one row stack full width, with More after four. Fixture `card-options`.
-   [x] Æmber flies from where it came from (`amberFlight.js`): a reaping creature, a card just
        played, a captured creature, the other pool, and into a forged key.
-   [x] Chat filter (Chat, Chat and log), as throneteki's. The server marks chat lines
        `type: 'chat'`.
-   [x] Fabric card canvases (cards, card backs, identity) draw at the size they show times the
        pixel ratio, and again when that size changes: the browser blurs a canvas it shrinks.
-   [x] Each player's bar: avatar (ringed in gold on their turn), name, keys, Æmber, chains, key
        cost, houses and deck. In manual mode Æmber and chains get a +/- stepper, which on phones
        opens from the stat in a popover.
-   [x] The tide, prophecies and token cards stay with their players (chosen from mock-ups, option
        A): prophecies 2×2 in their owner's strip beside the identity, opening over that side on
        phones; the token card peeking from behind the identity; the tide on the midline, a card
        beside the rows on `wide` and `short` and a pill across it on `narrow`, raised by a tap.
        The strip and rows budget for them only when shown. `ReferenceCardPane` is gone. Dev board
        fixture `shared`.
-   [x] House choice as large house chips, for the turn's house (buttons with house icons) and
        abilities' (`house-select`), compact when there are more than six. Card and trait lookups
        sit in the dock's options line, in the column's More panel, and inline in the panel.
-   [x] Start and end overlays (`BoardOverlays`): the players and their decks at the start, the
        winner, why they won, keys, Æmber and time played at the end, with the Continue and Rematch
        choices. The server sends `winReason`, `startedAt` and `finishedAt`. Seen overlays are kept
        for the session, the game menu shows the result again, and a setting turns them off. Dev
        board action "Start the game".
-   [x] The time limit clock, restyled at the end of the opponent's bar, and the time played when
        there is no limit. Kept in step with the server's time (`clockSync.js`, a `clock` ping that
        also gives the response time again). Keyteki offers no chess clock. Dev board toggle `limit`.
-   [x] An upgrade being attached is shown face up to both players beside its player's creatures,
        marked "Attaching", while its creature is chosen (`game.pendingAttachments`). Dev board
        action "Start attaching an upgrade".

### Phase 7: sheets, menu and phone chat

-   [x] `SheetHost` and `BoardSheet`: on phones and touch-only tablets a pile opens in a sheet along
        its owner's edge of the board, with chips for that player's other piles. Full height shows
        the cards, the handle folds it to a strip, and carrying a card off it tucks it half away
        (peek); resting the card on a chip opens that pile. A swipe towards the edge, the close
        button or a tap elsewhere closes it, and that tap clicks nothing else.
-   [x] Hold a card on touch to preview it, sliding on to the cards passed; a tap no longer zooms,
        and a held card is not clicked. The zoom is drawn again with each new state, so it stays
        live (`holdPreview.js`).
-   [x] `GameMenu`: settings, mute, manual mode, copy the log, full screen, concede, leave. Tools
        that fit stay in our bar; the rest go in ☰, which marks manual mode and new spectators.
        Keyboard shortcuts come with phase 8.
-   [x] The chat is throneteki's drawer on every layout: beside the board on `wide`, and over the
        whole board on phones, above the keyboard. Its close button, or a swipe, closes it.
-   [x] Spectators watch without acting: only chat is sent, and their bar has no settings or manual
        mode. A spectator list from the menu, with a search from 10 watchers.
-   [x] New log lines shown briefly over the turn track while the chat is closed, with a skip and a
        count of lines waiting (`useLogFeed`).
-   [x] The navbar over the board on phones, sliding down while the game menu or one of its own
        menus is open; a full screen button in the navbar. The navbar's game menu gives way to the
        board's.

### Phase 8: polish

-   [x] Work through the fixes in throneteki's #3846, #3847 and #3848 for anything that applies.
-   [x] Darken cards that can't be used, opponents' too (needs a server change).
-   [x] Keyboard shortcuts (#3810), with a setting to turn them off.
-   [x] Hold a carried card over a card in play to put it underneath (`underHold.js`, a server
        drop change).
-   [x] Board settings (animations, overlays) saved to the account, as throneteki's `hudSettings`.
-   [x] Card and interface size sliders, as throneteki's `HudSettings`, with a live preview and a
        warning when the board won't fit, in place of the card size tiles and the three interface
        sizes.
-   [x] `?perf` render counts (`perf.js`).

## Checks each phase

-   `npm test` and `npm run lint` pass.
-   Screenshots at 1440px and 390px, dark and light, of every page or board state the phase touches.
-   New strings are in every locale.
