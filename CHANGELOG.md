# Changelog

All notable changes to LiveType are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [5.7.0] - 2026-12-23

### Added
- Light snow falls behind the home page from 15 December to 15 January. The snowflake button turns it off, and it stops by itself after that.
- Clicking empty space on the home page throws a snowball, and snow slowly piles up on the panels.

### Fixed
- JSON Compare: Format both now says why a side can't be formatted and puts the cursor on the problem.
- JSON that is cut off now says "The JSON ends too early" instead of a confusing message.
- Live sessions let the database sleep when no one is using them, so it stays within its free hours.

## [5.6.0] - 2026-12-22

### Added
- JavaScript Formatter: tidy JavaScript, or minify it. The code is only read, never run.
- Lorem Ipsum Generator: placeholder words, sentences or paragraphs, as text or HTML.
- Slug Generator: turn titles into clean URL slugs, one per line.
- Meta Tag Generator: write SEO and social tags with a search result and shared-link preview.
- CSP Header Checker: check a Content-Security-Policy, see what each part does, and copy it for nginx, Apache or HTML.
- Docker Run to Compose: turn docker run commands into a compose.yaml.
- CSS Easing Editor: drag a cubic-bezier curve, watch it play, and copy the CSS.
- Favicon Generator: make every favicon size from a letter or a picture, and download them as one zip. The picture is never sent.
- Text Encoder: text to binary, hex, Unicode, Morse, NATO and more, and back.
- HAR Viewer: read a .har file, filter requests, see a waterfall, and download a copy with tokens and cookies removed. The file is never sent or saved.
- HTTP Headers & Basic Auth: build or read a Basic Auth header and check response headers. Passwords are never saved or sent.
- Color Palette Generator: shade scales for Tailwind, CSS, SCSS or JSON, with matching colours.
- The site now has 72 tools.

### Fixed
- Notes in the HTML to JSX tool no longer touch the panel edges.

## [5.5.0] - 2026-12-22

### Added
- CSS Formatter: tidy CSS, or minify it.
- HTML Formatter: tidy HTML, or minify it. The HTML is only read, never run.
- HTML to JSX: turn HTML or SVG into React JSX, optionally as a whole component.
- SVG Optimizer: make SVG files smaller, see the picture, and copy them as SVG, a CSS data URI or a React component.
- Gradient & Shadow Generator: make CSS gradients and layered shadows with sliders and a live preview.
- .gitignore Generator: pick your languages, frameworks, system and editor to get one .gitignore.
- 2FA Code Generator: see and check time-based 2FA codes for a test secret, with a QR code for authenticator apps. The secret is never saved or sent.
- Text Encryption: lock text with a password (AES-256-GCM) and unlock it again. Nothing is saved or sent.
- The site now has 60 tools.

## [5.4.0] - 2026-12-19

### Added

- Six new tools, all running in your browser:
  - User-Agent Parser: browser, engine, system, device and bots; paste a log to count each kind. Your own browser's client hints too.
  - Keyboard Event Viewer: event.key, event.code, keyCode, location and modifiers, with a ready if-statement. Keys are never saved.
  - Semver Range Checker: which versions an npm range such as ^1.2.0 allows, the highest match, and the range in plain comparators.
  - Markdown Table Generator: CSV, cells copied from Excel or Sheets, or JSON into a lined-up Markdown table; tidy a table or copy it back as CSV.
  - CSS Unit Converter: px, rem, em, %, pt and viewport units, and fluid clamp() sizes.
  - Hex Viewer: the bytes of text or any file as a hex dump, hex back to text, and bytes as \x, a C array or Base64.
- The site now has 52 tools.

### Changed

- The word "live" in the home headline no longer sits in a box: it is green, with a small pulsing dot.

## [5.3.0] - 2026-12-18

### Added

- Eight new tools, all running in your browser:
  - QR Code Generator: links, text or Wi-Fi, with error correction and colors, as PNG or SVG.
  - Image Converter: convert to WebP, JPEG or PNG, resize and set quality; camera and GPS data are removed.
  - JSON to Code: Go, Python, Rust, Java and C# types from JSON.
  - Line Tools: sort, remove repeats and empty lines, trim and reverse.
  - Fake Data Generator: test rows as JSON, CSV, SQL or JSON lines, repeatable until you ask for new data.
  - Hidden Character Finder: zero-width, direction (Trojan Source), odd spaces, control and look-alike characters, with a cleaner.
  - Color Contrast Checker: WCAG AA and AAA grades and the closest color that passes.
  - Bcrypt Hash and Verify: make a hash or check a password. Passwords are never saved or sent, and there is no share link.
- The site now has 46 tools.

## [5.2.0] - 2026-12-18

### Added

- Seven new tools, all running in your browser:
  - JSONPath Tester: run a query on JSON and see each match and its path.
  - JSON Schema Validator: check JSON against a schema, or make a schema from sample data.
  - TOML Converter: TOML to JSON and back, with the line of each mistake.
  - XML Formatter: format, minify and check XML, or turn it into JSON.
  - Docker Compose Validator: find typos, port clashes, broken depends_on and missing volumes.
  - Log Analyzer: count errors and warnings, find repeated messages, filter lines.
  - .env Checker: find duplicates and bad lines, compare with .env.example, convert. Never saved or sent.
- The site now has 38 tools.

### Changed

- The site opens in the dark theme for new visitors. The theme button still switches to light, and that choice is kept.
- In the light theme the tool work area is light too; it stays dark in the dark theme.

### Fixed

- On tablet-width screens the search box no longer covers the logo and the theme button.
- The tool lists on the home page and the Tools page now fit any number of tools per group, with rows still lined up.

## [5.1.0] - 2026-12-18

### Added

- Six new tools, all running in your browser: YAML to JSON Converter (and back, with warnings for values that change type), Subnet Calculator (IPv4 and IPv6), Chmod Calculator, HTML Entities, String Escaper and HTTP Status Codes.
- YAML colours in code views.

### Changed


- Home page: on wide screens the headline and the paste box now sit side by side, so no empty space on the left and right.

### Fixed

- The site stays up when the session database is unavailable; live sessions are then kept in memory.
- The tool list on the left no longer jumps when you open another tool; it keeps its scroll spot.

## [5.0.0] - 2026-12-18

### Added

- New look across the whole site: a full-width layout and self-hosted IBM Plex fonts, with smooth page transitions and faster page loads.
- Tools are sorted into five colour-coded groups (Data, Time and numbers, Code, Text, Security), each with its own colour and icon.
- New Tools page: every tool, grouped and coloured, with no duplicate search bar.
- New home page: a live demo surrounded by working tiles (Unix time, JWT, Base64, UUID, Colour, Cron). Each tile updates by itself and opens its tool.
- Paste anything on the home page and it tells you which tool to use.
- Progress ring in the top bar shows how many tools you have tried. It is kept only in this browser.
- New search box (Ctrl+K or ⌘K): tools listed by group with icons, matches underlined, and arrow keys to move.

### Changed


- All buttons, inputs and menus now have square corners and matching heights.
- Tool headers are calmer: a small tinted icon, no glow, a grey path line, so the tool gets your attention.

### Fixed

- Opening a host link without its key no longer stops the page with an error.

## [4.19.0] - 2026-12-15

### Added

- Markdown Preview keeps your draft in this browser after you close the tab, so a closed tab or a restart no longer loses your writing. Clear draft removes it. The privacy page says so.

### Fixed

- Tool pages use the whole window width, with no empty bands at the sides on wide screens.
- The home page uses the whole window width, so big screens show no empty bands at the sides.
- The header links (Tools, Diff checker, Live sessions) now line up with the logo and icons instead of sitting a little lower, with more room between them.
- JWT Decoder: the two empty panes now show their messages on the same line.
- The help, steps, questions and related tools under every tool now line up exactly (related tools fill the whole row) with the tool's left and right edges, including on Diff Checker.
- Time Zone and Timestamp toolbars no longer show rows through them when you scroll.
- No empty strip under the editor before the "Runs in your browser" line.
- Markdown Preview uses the whole width: the contents list sits at the left, the text fills the rest, the list stays in view while you scroll, and a heading you click lands below the toolbar instead of under it.
- Diff checker: removed two links to a merge page that does not exist yet (they led to a "not found" page).
- Viewer page: the theme button sits at the right end of the top bar again, as on the host page.
- Home page demo: the "You" name tag no longer covers the code, and Mei's pointer no longer gets cut off at the bottom of the window.

### Changed


- New design. The home page now puts the product first: a paste box and the live session demo side by side, then every tool in four plain lists (Data, Code, Encode, Text), then six short facts about live sessions. The demo opens mid-session so it is never empty, and the paste box shows example inputs being typed. On phones the tool list shows names only. The pill badge, the numbers strip, the grid background and the big dark banner are gone.
- The tools page uses the same plain lists, with a simple title and search, and "Recently used" is now one line of links.
- Tool pages have a smaller title, so the tool starts higher, and the guide below reads as a plain article: no boxes, plain numbered steps, and related tools as simple links.
- One small footer on every page instead of the long list of links. Ctrl K / ⌘K search still finds every tool.
- A calmer look everywhere: one typeface (no serif or italic headings), solid green instead of gradient text, labels in normal sentence case, no sparkle icons in empty panes, and no green glows.
- The Diff checker matches the other tools: the same top bar with Tools and search, the tool list on the left, a plain title, and the two text boxes and the result run edge to edge inside the dark window instead of sitting in boxes of their own.
- Much less text under each tool: one short paragraph, then "How to use it", "Questions and answers" and "More about" as rows you open with a click. The small "i" button next to the title is gone; its tips are now under "How to use it".
- Home page is shorter and calmer: one line under the title, and the tools sit in one neat grid of names (their descriptions are on the Tools page).


## [4.18.0] - 2026-12-15

### Added

- Markdown Preview has a Write, Split and Preview switch. Preview gives the formatted document the whole width, with a clickable contents list of its headings, and the tool remembers your choice.
- Markdown renders like GitHub: nested lists, footnotes, Note, Tip, Warning, Important and Caution boxes, table column alignment, clickable web addresses and headings you can link to.
- Code blocks in Markdown are coloured by language.
- Copy formatted pastes the preview into Google Docs, Word, email or Slack with its headings and bold intact. Open file loads a .md file.
- In Split view the preview scrolls along with the Markdown.

### Changed


- A single line break in a Markdown paragraph is now a space, as on GitHub. End a line with two spaces or a backslash to force a break.

## [4.17.0] - 2026-12-11
### Changed

- Hash Generator shows the hashes right under your text; "Compare a hash, or use a key (HMAC)" is folded below them and opens on its own when a compare hash is restored. Hex/Base64 moved into the results header.
- Color Converter shows HEX, RGB, HSL and OKLCH up front; HWB, OKLab, LAB, LCH and Display P3 are under "More formats".
- Regex Tester folds Replace; it opens on its own when a replacement is set or comes in a link.
- More room for the tool on every tool page: the page is wider on big screens (1440px), the title block is about half as tall, the breadcrumb shows only on small screens (the sidebar already names the group), and main editors grow to fill a laptop screen.
- The help below each tool is quieter: smaller text, and each question is a one-line row that opens on click.
- Tools read like an editor: no boxes inside the tool window. Panes run edge to edge, split only by thin lines, and pane labels line up in one row.
- Second rows of controls, the Timestamp clock and the Word Counter figures are no longer boxed; the typing area and the result share one background.
- Time Zone day names are easier to read, and Regex's More button is easier to tap on phones.
- The tool list on the left stays put. It scrolls on its own, so scrolling the page or opening a question no longer moves it.
- The line under each tool title no longer repeats "Runs in your browser; nothing is uploaded" (the tool's bottom strip says it), and "What it does" shows its first paragraph with the rest under "More about …".

## [4.16.0] - 2026-12-07
### Fixed
- The home page now lists SSH Key Generator, Certificate Decoder and Byte Size Converter, so ⌘K finds them there too. A test now fails if a tool is missing from the home page.
### Changed

- Regex Tester shows the four common flags (g, i, m, s); u, v and y sit behind "More" and open on their own when a pasted pattern uses them.
- Shorter search-result descriptions for 12 tools (165 characters or less).
- The "New" label on the home page points to the SSH key and certificate tools.

## [4.15.0] - 2026-12-07

### Added

- SSH Key Generator: makes Ed25519 key pairs in OpenSSH format, with the SHA256 fingerprint, on the user's device. Keys are never saved or sent.
- Certificate Decoder: reads a PEM certificate or a whole chain (or a .pem/.crt/.cer file, text or DER) and shows subject, issuer, expiry, SANs, key, fingerprints and usage. It warns about expired certificates, SHA-1/MD5 signatures and short RSA keys, and refuses private keys.
- Byte Size Converter: KB, MB, GB next to KiB, MiB, GiB, plus bits for network speeds.
- JWT tool: a Create mode signs HS256, HS384 and HS512 tokens. The secret is never saved, and short secrets get a warning.
- Live session viewer: link preview tags (generic text only, never session content) and a "Start your own" button.
- Sitemap: every page now has a lastmod date.

## [4.14.0] - 2026-12-07

### Changed


- Tools open simpler: extra boxes (Regex explanation, tests and other languages; Color contrast and shades; JWT signature check; UUID inspector; Cron in other formats; Timestamp in other cities; Meeting planner; Word Counter top words) start folded. Click a box title to open it; the page remembers which ones you opened.

## [4.13.0] - 2026-12-04

### Added

- Time Zone Converter: Copy link shares the date, time and cities. The link opens in the reader's own time zone, with their city added to the list.
- Time Zone Converter: Add to calendar, for Google Calendar, Outlook, or an .ics file for any calendar app. The event holds every city's time and the share link.
- Time Zone Converter: a warning when a city changes its clocks in the weeks after your date, with how the gap to the other cities changes.
- Time Zone Converter: short names that mean more than one zone (IST, CST, BST, AST, EST, MST, GST) list every meaning, e.g. IST for India, Ireland or Israel, and the tool tells you which one it picked. About 35 more short names are understood, such as ET, PT, CET, AEDT and NZST.
- Meeting Planner: weekends follow each country, so Friday is off in Riyadh, Doha and Cairo, and Sunday is a work day there. Weekend hours are shaded.
- Meeting Planner: set working hours for each city (Working hours button). They are kept in the Copy link.
- Meeting Planner: when no hour suits everyone, it marks the closest hour and says how many cities are at work then.
- Word Counter: unique words and UTF-8 bytes, so ten counts in all.
- JSON to CSV: Safe for Excel, on by default. Text that starts with =, +, - or @ gets an apostrophe in front, so a spreadsheet shows it instead of running it as a formula. The status line says how many cells it changed.
- Timestamp Converter: pick the unit (seconds, milliseconds, microseconds, nanoseconds) when the guess from the length is wrong.
- Hash Generator: Base64 output, and Compare with accepts hex in any case, Base64, an SRI value (sha256-…) or a whole sha256sum line.
- UUID Generator: Inspect a UUID shows the variant, and warns when an ID isn't a standard UUID, so its version means nothing.
- Diff Checker: a note when the two sides use different line endings (Windows CRLF and Unix LF), and when a very large change can't be matched line by line.
- Privacy: tool pages without Share live are now locked by the browser so they can't make any network request, even by mistake. The status line says "network calls blocked", and you can check it in your browser's developer tools.
- Privacy: Share live and Discuss live look for keys, tokens and passwords (private keys, AWS, GitHub, Slack, Stripe and Google keys, JWTs, passwords in links) and replace them with [hidden] before anything is sent. Your own copy is not changed.
- Markdown Preview: says when images from other sites are not loaded, so nobody can track that the page was opened.
- The privacy page explains what the tools keep and how to check that nothing is sent.
- JWT Decoder: check the signature on your device. Paste the shared secret (HS256/384/512, as text or Base64URL) or the public key (RS, PS, ES, EdDSA) as PEM, a certificate, a JWK or a whole key set (JWKS); the key is picked by its kid. Keys are never saved or fetched, and private keys are refused.
- JWT Decoder: warnings for alg none, key confusion (an HS token checked with a public key), a missing or very long expiry, times in milliseconds, a token not valid yet, and a header that names its own key. Encrypted tokens (JWE) are recognised and explained.
- JWT Decoder: every claim is listed with what it means, including OpenID Connect and Microsoft claims like azp, scope, amr, tid and oid.
- Hash Generator: hash files up to 1 GB (open or drop), read on your device and never uploaded. Paste the checksum from a download page into Compare with to check the file.
- Hash Generator: HMAC-SHA-1/256/384/512 with a key as text, hex or Base64 (never saved), an SRI row ready for integrity="…", and MD5 and CRC32 marked "checksums only".
- Base64 Encoder: open or drop a file or image to get its Base64 or a data URI, with an image preview.
- Base64 Encoder: decoding something that isn't text gives the file back: it names the type (PNG, JPEG, PDF, ZIP and more), shows the first bytes as hex, previews images and offers Download. It also says what it fixed (URL-safe letters, missing padding, line breaks).
- JSON Formatter: Repair fixes comments, trailing and missing commas, single quotes, bare keys, Python True/None, code fences, JSON Lines and cut-off text, and lists every fix it made. Undo repair brings back the original.
- JSON Formatter: errors show the line with a ^ under the problem, and Go to error puts the cursor there. Chrome errors that name no position now get one too.
- JSON Formatter: Tree view with arrow-key support. Pick any value to copy its path (.order.items[0].sku) or its value, or filter the output by a path; [*] picks every item.
- JSON Formatter: open or drop a file up to 50 MB. Files over 1 MB are formatted off the page so typing stays smooth, and the status line counts values. String output gives the JSON as one escaped string, and JSON saved inside a string can be unescaped in one click.
- JSON Compare: side-by-side view with the changed lines marked, plus a List view where clicking a path jumps to that line.
- JSON Compare: list items that share an id (id, _id, uuid, key, slug, sku, code or name) are matched by it, so inserting one item shows as one added item instead of every later item changing. Ignore list order is an option.
- JSON Compare: Ignore noisy fields by name (updatedAt) or by path (.meta.requestId, .users[*].lastSeen), Copy as JSON Patch (RFC 6902), and open a file on either side.
- JSON to CSV: choose how lists are written: kept as JSON in one cell, joined with ;, a column each (tags.0, tags.1) or a row each. Reads JSON Lines, opens files up to 50 MB, and shows the result as a table.
- CSV to JSON: Nest dotted columns turns user.name back into {"user":{"name":…}} and tags.0, tags.1 back into a list. Cells holding JSON become JSON when Detect types is on.
- JSON to TypeScript: Zod schema output, interface or type, export, readonly and | undefined options, several samples as JSON Lines merged into one type, and open a file.
- Timestamp Converter: a Time zone for dates written without one, and Same moment in for any list of cities.
- Timestamp Converter: ISO 8601 with offset, RFC 2822, HTTP date, ISO week, day of year, Excel serial, .NET ticks and Windows FILETIME, both ways.
- Timestamp Converter: reads the time inside a MongoDB ObjectId, a ULID or a UUID v1/v7, and warns when a clock time is skipped or repeated by daylight saving.
- Timestamp Converter: Annotate a log adds the readable time after every Unix time and ISO time in a pasted log, JSON or CSV.
- Cron Explainer: reads Quartz, Spring and AWS EventBridge schedules as well as Unix cron, detects which one, and explains L, W, # and ?.
- Cron Explainer: Runs in any time zone, with runs on a daylight-saving change flagged and what each scheduler does then.
- Cron Explainer: the same schedule in the other formats, with weekday numbers fixed (1-5 in Unix cron is 2-6 in Quartz), and a warning for GitHub Actions schedules under 5 minutes.
- Smart paste: 16- and 19-digit times, ObjectIds, ULIDs and Quartz/AWS schedules open the right tool.
- UUID Generator: v5 UUIDs from a name and namespace (DNS, URL, OID, X.500 or your own), and ULIDs.
- UUID Generator: wrap in braces, quotes or as a URN, list one per line, comma separated or as a JSON array, and download the list.
- UUID Generator: the inspector reads ULIDs too and converts between ULID and UUID; for v1 and v6 it shows the clock sequence and node, and warns when the node is a real network card (MAC) address.
- UUID Generator: a colored strip shows which part of an ID is time, version, variant, node or random.
- Number Base: pick a width from 8 to 128 bits to see signed (two's complement) and unsigned values, hex, and the bytes in big- and little-endian order.
- Number Base: a bit grid where every bit can be clicked to flip it; values that do not fit the width are flagged.
- Number Base: Floating point mode for 16, 32 and 64-bit IEEE 754 floats, with sign, exponent and fraction bits, the exact stored value and the rounding error; bit patterns such as 0x3fb999999999999a read back.
- cURL to Code: 8 more languages: Node.js axios, Python httpx, PHP curl, Java HttpClient, C# HttpClient, Rust reqwest, PowerShell and a clean multi-line curl, next to fetch, Python requests and Go. The language is now a drop-down.
- cURL to Code: reads a fetch(…) call or a PowerShell Invoke-WebRequest too (Chrome's Copy as fetch and Copy as PowerShell), and pasting one on the home page opens the tool. A fetch call is read as data, never run.
- cURL to Code: -L (follow redirects), -m (max time), --connect-timeout and --compressed now carry into the code, using each library's own setting; when a library has none, a comment says so.
- cURL to Code: Hide secrets replaces Authorization values, cookies, the -u password, API keys, tokens and secret-named fields with [hidden] and lists what was hidden. Without it, a note warns when the request carries credentials.
- Code view and live sessions: PHP and PowerShell highlighting.
- SQL Formatter: pick a dialect (PostgreSQL, MySQL / MariaDB, SQLite, SQL Server, BigQuery, Snowflake) so [names], GO, # comments, backslash strings, $$ bodies and Snowflake paths are read the way your database reads them. QUALIFY and CROSS / OUTER APPLY are laid out too.
- SQL Formatter: CASE puts each WHEN and ELSE on its own line with END under CASE; CREATE TABLE puts one column or constraint per line.
- SQL Formatter: error hints under the result for an unclosed string, quoted name, bracket or comment, a stray ) or a CASE without END, with line and column.
- SQL Formatter: Strip comments (optimizer hints like /*+ … */ are kept), and stored procedures with BEGIN … END and MySQL DELIMITER blocks are passed through as typed.
- Color Converter: reads and writes every CSS color format: HEX, RGB, HSL, HWB, OKLCH, OKLab, LAB, LCH and color(display-p3 …) (srgb, srgb-linear, rec2020 and xyz are read too). Every printed value reads back to the same color.
- Color Converter: a gamut note says whether the color fits in sRGB, Display P3 or Rec. 2020. A color outside sRGB gets the nearest sRGB HEX, RGB, HSL and HWB, found the CSS Color 4 way (lower chroma, not cut channels), and the swatch shows the exact color on wide-gamut screens.
- Color Converter: check contrast against any second color, with Swap, graded for body text, large text and icons; see-through colors are blended first.
- Color Converter: an 11-step shade scale (50 to 950) on OKLCH lightness, with your color at its own step; click a shade to copy it, or copy the scale as CSS variables in HEX or OKLCH. Pick from screen in Chrome and Edge.
- Password Generator: Passphrase mode with words from the EFF large word list (3 to 12 words, choice of separator, capitals and a number), and a PIN mode (4 to 12 digits).
- Password Generator: type the exact symbols a site allows, and characters to leave out; lengths now go up to 128. The strength line explains what its bits mean.
- URL Encoder: four encoding styles: one value, whole URL, form (+ for spaces) and strict RFC 3986 (also escapes ! ' ( ) *).
- URL Encoder: query parameters are an editable table; change, add or remove one and copy the rebuilt URL.
- URL Encoder: spots double encoding (%2520) and offers Decode again; shows international hosts as read and as punycode, and warns about look-alike letters.
- Regex Tester: a plain-words explanation of the pattern, nested the way its groups nest.
- Regex Tester: test lines that should and should not match, re-checked on every edit; flags v and y added.
- Regex Tester: the pattern as Python, Go, Java and .NET code, with what differs in each; paste /pattern/flags or a quoted string from code; Copy link keeps everything after the # so our server never sees it.

### Changed


- Privacy: the JWT Decoder no longer has a Share live button, so a token's contents can't be sent to a session by accident.
- Privacy: the JWT Decoder, Hash Generator and Base64 Encoder no longer keep what you paste when you reload the page. Only their settings are kept.
- Case Converter: Title Case, Sentence case, lower and UPPER case now work on whole sentences. They keep punctuation, apostrophes, acronyms like NASA and names like iPhone, and Title Case keeps small words (of, and, the) lower case. Code names on their own line still convert as before.
- Word Counter: emoji count as one character, Chinese and Japanese text is split into real words, hyphenated words count once, and abbreviations like Dr. or e.g. no longer end a sentence.
- Regex Tester: a pattern that takes too long can no longer freeze the page. It runs in the background and stops after one second with a note on why.
- Timestamp Converter: says which time zone a date without one was read in (yours unless you pick another).
- UUID Generator: v7 UUIDs made in the same millisecond now always come out in order (RFC 9562 counter).
- Privacy: Share live (JSON, SQL, Markdown) and Discuss live (Diff) now ask before sending your text to a live session, and remind you to take out passwords, keys and tokens. The privacy answers in the tool guides now say this too.
- Every page gets the new modern look. The tools index opens with a big headline, a search field that opens the quick switcher (also on Ctrl K / ⌘K), large group headings with a count, joined tool cards and a closing "Pair on it live" band.
- Tool pages: each tool now sits in a dark workspace window with a green top edge, its buttons in a title bar and a status line ("Runs in your browser · nothing is uploaded"). Bigger titles, a gradient tool icon and a bolder guide with numbered steps and a joined questions panel.
- On the home page, two light rays travel along the lines of the background grid to find each other, taking a new route every time. When they meet they flash, change colour and start again. They stop if your device asks for reduced motion.
- The diff checker uses the same dark window. The privacy page has numbered sections. Live session pages get the green top edge and a soft glow.
- A new live session opens in Code mode with line numbers, like the home page preview. While it is empty, a short welcome shows the viewer link with a Copy button.
- Time Zone Converter: the date, time and city pickers are now drawn by the page, so they match the dark theme. Pick a day on a calendar, a time from a half-hour list (24-hour and 12-hour), or a city from a searchable list. All work with the keyboard.

### Fixed

- SQL Formatter: a comment before a comma no longer leaves the comma alone on the next line, and "select - -1" is no longer turned into a "--" comment.
- cURL to Code: a command with both -u and an Authorization header now sends only the header, as curl does, instead of two Authorization headers.
- On phones, some pages were a few pixels wider than the screen and could slide sideways.
- Time Zone Converter: BST now means British Summer Time (it was read as Bangladesh), and EST, MST and AST follow daylight saving.
- Replay no longer jumps while it plays: the box opens at the size of the finished text, and the code no longer shifts right when the line numbers reach 10.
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
