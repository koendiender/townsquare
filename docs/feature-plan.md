# Plan: closing the gap with botc.app

This plan covers the features botc.app has that this fork lacked. Each phase
is a separate commit, so it can be reviewed and reverted on its own.

Three items can't be built the way botc.app does them, and the plan does them
differently:

- **Native iOS/Android apps** need app-store builds. Instead the site becomes
  an installable web app (manifest and service worker) with a phone layout.
- **Accounts, friends and server-side game history** need a database, sign-in,
  password resets and moderation. Instead each browser keeps a local profile
  (name, pronouns, preferred language) and a local history of finished games.
  Real accounts are left as a later decision.
- **botc.app's script library** is a hosted database. Instead the app ships a
  library of the official editions and teensyville scripts, plus "My scripts"
  for every script you load, and loading a script from a URL.

## Status

All nine phases are built. Where the result differs from the plan:

- Character icons are the official WebP files, not PNG, and the old
  `hatred.json` is replaced by `jinxes.json` from the official data.
- The official data has no teensyville script lists, so the script library is
  the editions, the existing list of popular scripts and "My scripts". No
  official scripts were added by hand.
- Character guesses needed no new code: a player can already put characters
  on other players' tokens, and that never leaves their screen.
- The phone layout keeps the existing controls instead of a bottom toolbar.
- Text that is built when it is sent (game log entries, info cards, notices)
  is in the sender's language.

## Phase 1: Character data

- Add `scripts/update-roles.js`, which converts the official tool-maker data
  from `ThePandemoniumInstitute/botc-release` (`resources/data/roles.json`,
  `nightsheet.json` and `jinxes.json`) into this app's format. It works out
  the night order numbers from the night sheet.
- Update `roles.json`, `fabled.json` and `hatred.json` to the full list
  (about 180 characters).
- Add the missing character icons, converted to PNG.
- Add the Loric team: chosen like Fabled, shown with the Fabled, and taking
  part in the night order.

## Phase 2: Setup checking

- A `setup.js` helper works out the expected townsfolk, outsider, minion and
  demon counts for the player count, including characters that change them
  (Baron, Godfather, Fang Gu, Vigormortis, Balloonist, Lil' Monsta, Kazali,
  Summoner, Lord of Typhon, Legion, Hermit, Xaan and others with
  `[...]` setup text).
- The character selection shows the expected counts next to the selected
  counts, and the random draw respects the modifiers.

## Phase 3: Game flow

- **Day/night counter:** the session tracks "Day 2", "Night 3" and so on,
  synced to everyone and shown in the town info.
- **Game log:** dusk, dawn, deaths, nominations, votes and executions are
  logged automatically, and the Storyteller can add notes. Players see the
  public part of it; the Storyteller also sees private events.
- **Timers:** the Storyteller starts a countdown (presets or custom length,
  with a label). Everyone sees it and hears a sound when it runs out.
- **Player nominations:** in a live session a player can nominate or call for
  an exile from a player's menu during the day. The Storyteller accepts or
  declines, and an accepted nomination starts the normal vote.

## Phase 4: Night helper and info screens

- **Step-through night:** a panel walks the Storyteller through the night in
  order (dusk, minion info, demon info, each character, dawn), highlights
  the player who wakes, shows the reminder text and skips characters not in
  play.
- **Info screens:** the Storyteller can show a player a full-screen card with
  characters, players and text. Presets cover "You are", "This is the Demon",
  "These are your minions", the Demon's bluffs and a custom message. Players
  see the card until they dismiss it. Night steps offer the right preset.

## Phase 5: End of game

- The Storyteller declares good or evil the winner. Everyone sees a reveal
  screen with each player's character, the bluffs, the Fabled and the log.
- The finished game is saved to the local game history.

## Phase 6: Player tools

- **Notes:** a notepad per game, and a note per player in the player's menu.
- **Character guesses:** players can mark which character they think others
  are; this stays on their own screen and is never sent.
- **Profile:** a local name and pronouns, filled in when claiming a seat.
- **Game history:** a list of finished games with their reveal.

## Phase 7: Session management

- **Public game browser:** the Storyteller can list a session publicly with a
  name and script; the server lists open public sessions with player counts
  and anyone can join from the intro screen.
- **Kick:** the Storyteller can remove a player from the session.
- **Ready check:** the Storyteller asks everyone to confirm they're ready and
  sees who answered.
- **Co-Storytellers:** the Storyteller can make a connected participant a
  co-Storyteller. They receive the full grimoire and their changes are sent
  to the Storyteller, who applies them.

## Phase 8: Phone layout and installable app

- A web app manifest and a service worker that caches the app shell, so it
  can be installed on a phone or desktop.
- A layout for narrow screens: a smaller circle, full-width modals and a
  bottom toolbar that fits.

## Phase 9: Languages

- A small translation layer (`$t`) for the app's own text, with English and
  Dutch. Character names and abilities stay in English, because no official
  translations are published in the tool-maker data.
- The language is chosen in the menu and stored with the profile.

## Checking the work

- `npm run lint-ci` and `npm run build` after each phase.
- A Playwright check of the main flows with a Storyteller and two players in
  one local server: nominations, timers, info screens, the night helper,
  the end-of-game reveal, the game browser, kicking, the ready check and the
  co-Storyteller.
