# Changelog

All notable changes to LiveType are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [4.13.0] - 2026-12-04

### Added

- Time Zone Converter: Copy link shares the date, time and cities. The link opens in the reader's own time zone, with their city added to the list.
- Time Zone Converter: Add to calendar, for Google Calendar, Outlook, or an .ics file for any calendar app. The event holds every city's time and the share link.
- Time Zone Converter: a warning when a city changes its clocks in the weeks after your date, with how the gap to the other cities changes.
- Time Zone Converter: short names that mean more than one zone (IST, CST, BST, AST, EST, MST, GST) list every meaning, e.g. IST for India, Ireland or Israel, and the tool tells you which one it picked. About 35 more short names are understood, such as ET, PT, CET, AEDT and NZST.

### Changed

- Every page gets the new modern look. The tools index opens with a big headline, a search field that opens the quick switcher (also on Ctrl K / ⌘K), large group headings with a count, joined tool cards and a closing "Pair on it live" band.
- Tool pages: each tool now sits in a dark workspace window with a green top edge, its buttons in a title bar and a status line ("Runs in your browser · nothing is uploaded"). Bigger titles, a gradient tool icon and a bolder guide with numbered steps and a joined questions panel.
- On the home page, two light rays travel along the lines of the background grid to find each other, taking a new route every time. When they meet they flash, change colour and start again. They stop if your device asks for reduced motion.
- The diff checker uses the same dark window. The privacy page has numbered sections. Live session pages get the green top edge and a soft glow.
- A new live session opens in Code mode with line numbers, like the home page preview. While it is empty, a short welcome shows the viewer link with a Copy button.
- Time Zone Converter: the date, time and city pickers are now drawn by the page, so they match the dark theme. Pick a day on a calendar, a time from a half-hour list (24-hour and 12-hour), or a city from a searchable list. All work with the keyboard.

### Fixed

- On phones, some pages were a few pixels wider than the screen and could slide sideways.
- Time Zone Converter: BST now means British Summer Time (it was read as Bangladesh), and EST, MST and AST follow daylight saving.
- On phones, tool button bars no longer stick to the top of the screen, where they covered the field you were typing in. On Time Zone and Regex, the second bar no longer slides over the first.

## [4.12.0] - 2026-12-02

### Added

- Time Zone Converter and Meeting Planner: see one time in many cities, with daylight saving handled, and a 24-hour planner that marks the hours when everyone is at work. Runs in your browser.

### Changed

- Live session pages (host and viewer) have a new layout. The side cards are replaced by a row of icons on the right, like a dock. Click an icon to slide its panel open, and click it again (or press Esc) to close it. Icons show a count when new requests, questions or viewers arrive. On phones the icons sit at the bottom and panels slide up.
- The editor, panel and icons now form one square window, with no rounded frame or green glow around the editor.
- Code documents fill the whole editor, with no box inside the box and no second language bar. The host toolbar gets a Copy icon next to Replay and Download.
- Live session polish: one toolbar row while a viewer writes, a matching menu for replay speed and downloads, the language list shows every language, the ended notice joins the panel, side-panel text no longer changes the toolbar, and approving a pen request slides the side panel away when nothing else there needs you.
- New home page: a big centred headline with a "New" link to the latest tool, a dark live-session window that plays out a real session (people join, cursors move, the pen passes to a viewer who fixes a line, reactions pop up, a pasted JWT is decoded in place), a "Your turn" box that spots what you paste and opens the right tool, a strip of key numbers, a compact three-column tools index, and a closing "Start a live session" band.
- The Text/code, Font and Size menus in the editor toolbar are now flat dropdowns with a check on the current choice. They work with the keyboard (arrows, Enter, Esc, and typing a letter to jump).

## [4.11.1] - 2026-12-02

### Fixed

- Line numbers in tool results no longer split into two lines ("10" showing as "1" and "0") when the result has long lines. This affected every tool with numbered output.
- JSON to CSV: pasting JSON while "CSV → JSON" is selected now says "This is JSON, not CSV" instead of turning the JSON into nonsense rows.
- The input box in two-pane tools now fills its whole pane, so there is no empty strip under it.
- "comma-separated" in the JSON to CSV counts no longer breaks across two lines at the hyphen.

## [4.11.0] - 2026-12-02

### Added

- Four new tools: Password Generator, Color Converter, JSON to TypeScript and Number Base Converter. Each one has its own page, help guide and footer link, and everything runs in your browser.
- Pasting a colour (like #16794a or rgb(22, 121, 74)) anywhere on the site now offers to open it in the Color Converter.

### Changed

- Pages load much faster on repeat visits. Styles, scripts and images are now cached by the browser and only downloaded again after a new release.
- New share picture for links posted in chats and social media.
- Live session pages: the host and viewer toolbars now use the same quiet icon buttons, empty panels ("No questions yet.", "Nobody yet.") sit in soft dashed boxes, and the download menu fades in.
- "Recently used" on the home page shows three tools, so the row is always full.

## [4.10.0] - 2026-12-01

### Added

- "Recently used" row at the top of the home page and the Tools page, showing your last four tools. It is kept only in your own browser, and Clear removes it.
- Empty result boxes now show a small icon, one line of help and a "Try an example" button that fills in the tool's example.
- An "All tools" card at the end of the home page tool grid.

### Changed

- Light mode now uses the same green as dark mode, so the site is one colour in both. The logo mark and browser tab icon are green too. In JSON Compare, "changed" is now amber so it never looks like "added".
- Tool cards: the icon fills with colour on hover, and cards press in slightly when clicked. Turned off for people who prefer less motion.
- The home page shows tools three to a row, so every row is full.
- The footer on tool pages and the Diff Checker lines up with the page above it, on phones too.
- The words under the Start button and on the Tools page no longer say "Free".

## [4.9.1] - 2026-12-01

### Added

- cURL to Code reads Chrome's Windows "Copy as cURL (cmd)" format as well as the bash one.

### Changed

- On phones, the Example, Clear and Share buttons stay together on their own row instead of wrapping one at a time.
- On phones, the tool strip at the top scrolls to the tool you are on.
- The header now lines up with the page below it on tool pages and the Diff Checker.
- JSON Compare and JWT Decoder put Example and Clear on the right, like the other tools.
- UUID Generator has its own icon instead of sharing one with Word Counter.
- Pasting ordinary text that starts with "with", "delete" or "update" on the home page no longer offers the SQL Formatter.

### Fixed

- JSON Formatter, JSON Compare, JSON to CSV and cURL to Code kept only 16 to 17 digits of very large whole numbers, so an ID like 12345678901234567890 became 12345678901234567000. These numbers now stay exact.
- JSON that starts with an invisible byte order mark (common in files saved on Windows) is no longer an error.
- "Open in JSON Formatter" on an empty JWT now says there is nothing to open instead of doing nothing.

## [4.9.0] - 2026-12-01

### Added

- cURL to Code (/tools/curl): paste a curl command, for example from Chrome's "Copy as cURL", and get the same request as JavaScript fetch, Python requests or Go net/http.
- SQL Formatter (/tools/sql): lay out a messy one-line query one clause per line, with subqueries indented, or minify it back to one line.
- A new Code group in the tools menu and footer for these two tools.
- "Open in JSON Formatter" buttons on the JWT payload and on Base64 output that decodes to JSON.
- Paste a JWT, JSON, SQL, a curl command, a timestamp, a UUID or a cron schedule anywhere on the home page and it offers to open the right tool.

### Fixed

- On the Cron, Timestamp and Regex pages, the button or text next to the input box now lines up with the box instead of sitting higher.

## [4.8.0] - 2026-12-01

### Added

- JSON Compare (/tools/json-compare): paste two JSON documents and see every added, removed and changed value with its path. Key order and spacing are ignored.
- JSON to CSV (/tools/json-csv): turn a JSON list into CSV for Excel, or CSV back into JSON, and download the file. Nested objects become dotted columns.
- Cron Explainer (/tools/cron): read a cron schedule in plain English and see its next five run times, in your time zone or UTC.

## [4.7.0] - 2026-12-01

### Added

- Press ⌘K (Ctrl+K on Windows) on the home, diff or any tool page to jump to a tool. A search button in the top bar opens it too.
- Home page tool cards show their group: Data, Encode or Text.

### Changed

- The guide under each tool is easier to read: "What it does" and "How to use it" sit side by side on wide screens, steps are numbered, and each question has its own row.

## [4.6.1] - 2026-11-30

### Changed

- Diff checker: each input is now a card with a header bar showing its name, file name, and line and character count, and a green ring while you type in it.
- Diff checker: the main controls sit in one panel, with Share link and Save PDF next to Copy diff and Discuss live.
- The selected Split or Unified view stands out more clearly.
- Tool pages no longer flash the guide text for a moment before the tool appears.
- Text boxes on tool pages now have labels for screen readers.
- Shorter page titles and home page description, so Google shows them in full.
- The line and character counts above the diff boxes no longer shift while you type.

## [4.6.0] - 2026-11-30

### Added

- Every tool page, and the diff checker, now has a short guide below the tool: what it does, how to use it, common questions and related tools. The questions are also marked up as FAQ structured data for search engines.
- Diff checker: Load example button (also offered in the empty result), and it remembers your view settings (split or unified, wrap, fold, ignore whitespace or case, highlight and colours) on this device. Your text is never remembered between visits.
- The diff checker has the same full footer as the tool pages, with links to every tool.

### Changed

- The (i) help button opens on hover with a mouse. Click, tap and keyboard still work.

## [4.5.1] - 2026-11-30

### Changed

- Home page title and description now mention the diff checker and developer tools, so search engines describe the whole site.

## [4.5.0] - 2026-11-27

### Added

- Six more tools at devshire.in/tools: Regex tester (highlighted matches, groups, replace preview), Case converter, Word counter (reading time, most used words), Markdown preview (safe, copy the HTML), Hash generator (SHA-1/256/384/512 with compare) and UUID generator (v4 and v7, bulk, inspect any UUID).

## [4.4.0] - 2026-11-27

### Added

- Developer tools at devshire.in/tools: JSON formatter, Base64, URL encoder, JWT decoder and Timestamp converter. Each runs in the browser, keeps your input on refresh, has copy buttons and "Share live".
- Every tool has its own page, title and description, and is listed in the sitemap. Bigger footer linking every tool.

## [4.3.1] - 2026-11-27

### Changed

- Diff checker: "Open file" is now a compact file icon (hover says "Open a file from your computer"), and "How it works" moved into an (i) button next to the title.

## [4.3.0] - 2026-11-27

### Added

- Diff checker at devshire.in/diff. Compare two texts or files side by side or unified, with word-level highlights, ignore whitespace or case, jump between changes, and copy the diff. It runs entirely in the browser; nothing is uploaded.
- "Discuss live" on the diff checker starts a session with the diff already loaded.
- Diff language in code mode.
- Diff checker options: Smart, word or character highlights; syntax colours (auto from the file name); ignore text such as dates or IDs (plain text or a regular expression); wrap lines; fold unchanged lines; line numbers in both boxes.
- Merge arrows copy a single change from one side to the other.
- Share link: the text travels inside the link itself, so nothing is stored on our server.
- Save PDF prints just the comparison.

## [4.2.0] - 2026-11-26

### Added
- **Session timer:** the host page shows when the session will be deleted
  ("Ends in 23h 42m"). **Reset** restarts the 24-hour countdown. A session
  never lasts longer than 7 days.
- Viewers get a notification when the host answers their question.

### Changed
- Privacy page and home page describe the timer.

## [4.1.1] - 2026-11-26

### Fixed
- End session did nothing visible on devshire.in: the host and viewer pages
  kept showing the session, and the old host link still opened. Pages are now
  told the session is over, so both links stop working at once.

## [4.1.0] - 2026-11-26

### Added
- **End session:** the host can end a session for everyone. The text,
  questions and Replay are deleted at once, and both links stop working.
- **Privacy page** at devshire.in/privacy: what is stored, who can see a
  session, and when it is deleted. Linked from the home page footer.
- Home page: a "Why not just share your screen?" section.
- A preview card (image, title and description) when devshire.in is shared
  on WhatsApp, LinkedIn, X and similar apps, and structured data for search engines.

### Changed
- The example session on the home page is labelled "Example".
- At most 300 sessions at a time. Replay keeps the most recent 512 KB of a session.

### Security
- Limits per network: 10 new sessions per 10 minutes and 50 per day,
  60 open connections, and per session 15 open questions and 8 write requests,
  so one person cannot block others.
- The database connection must be encrypted.
- Browsers are told to always use HTTPS, and camera, microphone and location
  access are blocked.

## [4.0.2] - 2026-11-26

### Fixed
- Code mode in Firefox: pressing Enter on an empty line could hide the
  cursor, because the typing area scrolled a line ahead of the code.
- Code mode: the code area now fills the whole editor instead of being a
  smaller box that grew line by line, and clicking anywhere in it places the
  cursor.

## [4.0.1] - 2026-11-26

### Added
- **Download code as a source file:** in code mode the Download menu offers
  the code as a file for its language, such as `devshire.py` or `devshire.go`.
- **Watching list** on the host page: everyone connected, by name, with ✋ for
  a raised hand and "Writing" for whoever holds the pen. Viewers who have not
  typed a name show as "Guest 1", "Guest 2" and so on.
- Viewers' names are remembered and shared as soon as they type one, in either
  the question or the write-request form.

### Changed
- Dropdowns (Text/language, font, size, case) have one consistent look. In
  Chromium-based browsers the open list is styled too.
- Host toolbar: Replay and Download are icon buttons at the right end of the
  toolbar, and stay usable while a viewer holds the pen.
- Viewer page: one name field at the top of the panel, used for questions,
  write requests and the host's watching list. Request to write sends at once
  (it asks for a name first if there is none). Only Ask is a filled button.
  Copy all, Replay and Download are icon buttons, like the host toolbar.
  A "Questions" heading shows where answers will appear.
- Share card: the link and its copy button are one box, and the private host link note moved
  into a small "i" button.
- Host and viewer pages no longer show the scrolling "What's new" ticker, so
  nothing moves on screen during a session.
- Empty panels (write requests, questions, watching) show one short line
  instead of a large dashed box.
- Questions: Dismiss is a small × next to Answer, on the same row.
- On phones the formatting toolbar is one row that scrolls sideways, with
  Bold, Italic and Underline first, instead of four wrapped rows.
- Text documents use a normal reading font (System UI) by default instead of
  monospace. Code mode stays monospace.
- On phones, notifications appear at the top so they don't cover the panel.

### Removed
- Change case (Aa) and Clear formatting, which did not work reliably.

### Fixed
- Highlight colour showed for viewers but not in the writer's own editor, and
  highlighted text was white on yellow in dark mode. It is now dark and readable.
- The highlight could not be removed. Clicking the highlight button on
  highlighted text now removes it; with only the cursor inside a highlight,
  it turns the highlight off for what you type next. Picking a colour from
  the palette always applies that colour.
- Download as PDF no longer switches the page to light mode when the theme
  follows the system, and the PDF no longer includes the watching list.
- Subscript and superscript buttons now look different (x₂ and x²).
- Replay with nothing recorded greys out all its controls and hides the
  "Host writing" label. The speed menu's "1×" is vertically centred.

### Security
- The watching list never contains viewer IDs, only names, which are cleaned
  like other names.

## [4.0.0] - 2026-11-26

### Changed
- **LiveType is now DevShire** (devshire.in). Existing session links keep working.
- New look: warm paper and ink colours with one orange accent, a serif
  headline and a new logo. Dark mode is black with green accents.
- New home page: one headline, one Start button, a live preview of a session,
  and three steps that explain how it works.
- Downloads are named `devshire.doc`.

### Fixed
- The home page no longer says sessions are kept in memory only (untrue since 3.1).

## [3.1.0] - 2026-11-26

### Added
- **Sessions survive restarts and redeploys.** With `DATABASE_URL` set to a
  Postgres database (for example Neon's free plan), each session is saved every
  2 seconds and when the server shuts down. After a restart, the host and viewer
  pages reconnect on their own and find their text, questions and answers, and
  Replay recording intact. A crash loses at most the last 2 seconds of typing.
- Without `DATABASE_URL`, nothing changes: sessions stay in memory only.

### Changed
- After a restart the pen returns to the host. Raised hands and pending write
  requests are cleared, and viewers rejoin with new IDs, so an unanswered
  question is still shown to the host but no longer to the viewer who asked it.
- Host keys are now kept only as a SHA-256 hash, in memory and in the database.
- Saved sessions are deleted when they expire (24 hours after creation, or 6
  hours after the host leaves).

### Notes
- New dependency: `github.com/jackc/pgx/v5` (Postgres driver).
- Saved data is gzipped JSON, at most about 1.2 MB per session before compression.

## [3.0.1] - 2026-11-26

### Fixed
- Viewer page: in code mode the blinking live cursor showed as a stray line
  below the code box. It is now hidden while the document is code.

## [3.0.0] - 2026-11-26

### Added
- **Developer mode:** the writer picks a language from the new "Text / language"
  menu at the start of the toolbar. The document then shows as code with syntax
  colours, line numbers and a Copy code button, for everyone watching and in Replay.
  Languages: JavaScript, TypeScript, Python, Go, Rust, Java, C, C++, C#, SQL,
  Shell, JSON and plain code.
- Code editing: Tab indents (Escape then Tab leaves the editor), Enter keeps the
  indent and adds one level after `{`, `[`, `(` or `:`.
- Switching back to Text keeps the text. Font and colour tools are hidden while
  the document is code, since code has no formatting.
- Downloads of a code document contain the plain code.

### Notes
- No server changes: a code document is stored as a single `<pre>` element.
  Highlighting is a small built-in tokenizer, not a full parser, so unusual
  syntax can be coloured wrong. Automatic code formatting is not included.

## [2.3.1] - 2026-11-26

### Fixed
- Formatting toolbar: the highlight and text colour pickers showed as loose
  colour boxes that looked like a bug. Each is now one button with a small ▾
  that opens the palette. The bar under the letter shows the current colour.

## [2.3.0] - 2026-11-26

### Added
- **Typing playback:** a Replay button on the host and viewer pages opens a
  player that shows how the text was written: play/pause, restart, speed
  (0.5×, 1×, 2×, 4×), a timeline to jump to any point, and who was writing at
  each moment. Pauses longer than 2 seconds are shortened.
- The server records changes at most once per second as small edits rather
  than full copies, up to 1 MB per session. Past that, the oldest part is merged
  into a starting snapshot, so long sessions keep their most recent part.

### Changed
- Viewer page: reactions, Raise hand, Request to write and questions moved into
  one panel on the right side of the document (below it on narrow screens).

### Notes
- Anyone with the viewer link can replay the session from its start, including
  edits made before they joined. Recordings live in memory and end with the session.

## [2.2.0] - 2026-11-26

### Added
- **Reactions:** viewers send one of six emoji, which float up on every screen.
  Limited to one reaction per 300 ms per connection.
- **Raise hand:** viewers raise or lower a hand. The host sees how many hands
  are up, gets a notification, and can lower them all.
- **Questions:** viewers ask questions (max 280 characters, 3 open per viewer,
  50 per session). The host sees them in the side panel, with a notification,
  and can answer or dismiss each one. A question is visible only to the host and
  the asker until it is answered, then to every viewer.

### Fixed
- Viewer page: Download as Word failed while the viewer held the pen.

### Security
- Reactions are limited to a fixed emoji set, so they cannot carry text.
- Questions and answers are cleaned of control characters on the server and
  shown as plain text, never HTML. Viewer IDs are never sent to other clients.

## [2.1.0] - 2026-11-26

### Added
- Scrolling "What's new" ticker in the header of the host and viewer pages,
  showing new features and tips. It pauses on hover, hides on small screens,
  and stops moving when the user prefers reduced motion.

### Changed
- Host page: removed the "Your document" header row, and moved the Download
  menu into the formatting toolbar (right end). Download stays available while
  a viewer holds the pen.
- More spacing between formatting toolbar buttons and groups.

## [2.0.0] - 2026-11-26

### Added
- **Rich text formatting toolbar** for whoever holds the pen (host or an approved viewer):
  font family, font size, grow/shrink, change case (Sentence case, lowercase,
  UPPERCASE, Capitalize Each Word, tOGGLE cASE), clear formatting, bold, italic,
  underline, strikethrough, subscript, superscript, highlight color and font color.
  Ctrl/Cmd+B, I and U work as shortcuts, and active styles are shown on the buttons.
- **Dark mode toggle** in the header of every page. It follows the system setting
  until the user picks, then remembers the choice across pages and visits.
- **Download** menu on the host and viewer pages:
  - **Word (.doc)** keeps the formatting.
  - **PDF** uses the browser's print dialog ("Save as PDF") and prints only the document.
- End-to-end browser test (`web/test/e2e.mjs`) and a sanitizer self-check page
  (`web/test/sanitize.html`).

### Changed
- **Breaking:** the shared document is now HTML instead of plain text. The editor is
  a rich-text area instead of a `<textarea>`. Clients from 1.x and 2.0 cannot share
  a session, so deploy server and clients together. Sessions are in memory, so no
  data migration is needed.
- Pasted content is inserted as plain text and takes the formatting at the cursor.
- Theme is controlled by a `data-theme` attribute (set by `js/theme.js`) instead
  of only the system color scheme.

### Security
- Every page rebuilds incoming document HTML from an allowlist (`js/sanitize.js`)
  before displaying it, because a viewer holding the pen can send arbitrary HTML.
  Only formatting tags and a small set of safe styles survive. Scripts, event
  handlers, links, images and `url()` values are removed.
- The Content-Security-Policy is unchanged and still blocks inline styles and scripts.

### Known limitations
- Download is `.doc` (HTML that Word opens), not `.docx`.
- Change case rewrites the selection as plain text, so mixed formatting inside it is lost.
- Formatting uses `document.execCommand`. It is deprecated but supported by all
  current browsers. Tested in Chromium. Firefox and Safari need a manual check.

## [1.0.0]

### Added
- Live typing session with a shareable viewer link, write requests, and host
  approve, deny and take-back controls. Single Go binary with embedded web assets.

[4.11.1]: https://github.com/GaneshBalki/livetype/compare/v4.11.0...v4.11.1
[4.11.0]: https://github.com/GaneshBalki/livetype/compare/v4.10.0...v4.11.0
[4.10.0]: https://github.com/GaneshBalki/livetype/compare/v4.9.1...v4.10.0
[4.9.1]: https://github.com/GaneshBalki/livetype/compare/v4.9.0...v4.9.1
[4.9.0]: https://github.com/GaneshBalki/livetype/compare/v4.8.0...v4.9.0
[4.8.0]: https://github.com/GaneshBalki/livetype/compare/v4.7.0...v4.8.0
[4.7.0]: https://github.com/GaneshBalki/livetype/compare/v4.6.1...v4.7.0
[4.6.1]: https://github.com/GaneshBalki/livetype/compare/v4.6.0...v4.6.1
[4.6.0]: https://github.com/GaneshBalki/livetype/compare/v4.5.1...v4.6.0
[4.5.1]: https://github.com/GaneshBalki/livetype/compare/v4.5.0...v4.5.1
[4.5.0]: https://github.com/GaneshBalki/livetype/compare/v4.4.0...v4.5.0
[4.4.0]: https://github.com/GaneshBalki/livetype/compare/v4.3.1...v4.4.0
[4.3.1]: https://github.com/GaneshBalki/livetype/compare/v4.3.0...v4.3.1
[4.3.0]: https://github.com/GaneshBalki/livetype/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/GaneshBalki/livetype/compare/v4.1.1...v4.2.0
[4.1.1]: https://github.com/GaneshBalki/livetype/compare/v4.1.0...v4.1.1
[4.1.0]: https://github.com/GaneshBalki/livetype/compare/v4.0.2...v4.1.0
[4.0.2]: https://github.com/GaneshBalki/livetype/compare/v4.0.1...v4.0.2
[4.0.1]: https://github.com/GaneshBalki/livetype/compare/v4.0.0...v4.0.1
[4.0.0]: https://github.com/GaneshBalki/livetype/compare/v3.1.0...v4.0.0
[3.1.0]: https://github.com/GaneshBalki/livetype/compare/v3.0.1...v3.1.0
[3.0.1]: https://github.com/GaneshBalki/livetype/compare/v3.0.0...v3.0.1
[3.0.0]: https://github.com/GaneshBalki/livetype/compare/v2.3.1...v3.0.0
[2.3.1]: https://github.com/GaneshBalki/livetype/compare/v2.3.0...v2.3.1
[2.3.0]: https://github.com/GaneshBalki/livetype/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/GaneshBalki/livetype/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/GaneshBalki/livetype/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/GaneshBalki/livetype/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/GaneshBalki/livetype/releases/tag/v1.0.0
