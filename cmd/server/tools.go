package main

import (
	"bytes"
	"html/template"
	"log"
	"net/http"
)

// Tools: small developer tools at /tools/{slug}. Each runs in the browser
// (web/js/tools.js); the server only renders the page so search engines see
// a real title, description and help text for every tool.

type help struct{ B, T string }

type tool struct {
	Slug, Name, Group, Title, Desc, Blurb, Icon string
	Href                                        string // set for tools that live elsewhere (the diff checker)
	Help                                        []help
}

func (t *tool) URL() string {
	if t.Href != "" {
		return t.Href
	}
	return "/tools/" + t.Slug
}

var toolGroups = []string{"Data", "Time and numbers", "Code", "Text", "Security"}

var tools = []*tool{
	{Slug: "json", Name: "JSON Formatter", Group: "Data", Icon: "M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1",
		Title: "JSON Formatter, Validator and Repair – Tree View, Free | DevShire",
		Desc:  "Format, validate and repair JSON in your browser. Fixes comments and trailing commas, lists every fix, and shows a tree with copyable paths. Nothing is uploaded.",
		Blurb: "Format, validate and repair JSON. Every fix is listed; nothing is uploaded.",
		Help: []help{
			{"Repair:", "fixes comments, trailing commas, single quotes, Python True/None and cut-off text, and lists every change."},
			{"Errors:", "invalid JSON shows the line, the column and the spot, with Go to error."},
			{"Tree and paths:", "browse it as a tree, copy any path like .items[0].sku, or filter by one."},
			{"Private:", "everything runs on your device, even big files. Nothing is uploaded."},
		}},
	{Slug: "json-compare", Name: "JSON Compare", Group: "Data", Icon: "M8 3H6a2 2 0 0 0-2 2v4l-2 3 2 3v4a2 2 0 0 0 2 2h2M16 3h2a2 2 0 0 1 2 2v4l2 3-2 3v4a2 2 0 0 1-2 2h-2M9 10h6M9 14h6",
		Title: "JSON Compare – Diff Two JSON Files Online | DevShire",
		Desc:  "Compare two JSON documents and see every added, removed and changed value by its path. Match lists by id, ignore fields, get a JSON Patch. Runs in your browser.",
		Blurb: "See what changed between two JSON files, path by path.",
		Help: []help{
			{"Data, not text:", "key order, spacing and line breaks are ignored; only real changes show."},
			{"Paths:", "each change has a path like .order.items[0].qty that you can copy."},
			{"Lists:", "items with an id are matched by it, so one insert is one change; otherwise by position."},
			{"Ignore:", "skip noisy fields like updatedAt by name or by path."},
		}},
	{Slug: "json-csv", Name: "JSON to CSV", Group: "Data", Icon: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
		Title: "JSON to CSV Converter – and CSV to JSON, Online | DevShire",
		Desc:  "Convert JSON or JSON Lines to CSV, or CSV back to nested JSON. Nested objects become dotted columns, lists can become cells, columns or rows. Download the file.",
		Blurb: "Turn JSON into a CSV file for Excel, or CSV into JSON.",
		Help: []help{
			{"Nested data:", "user.name becomes its own column; pick how lists are written: one cell, joined, a column each or a row each."},
			{"Separators:", "comma, semicolon, tab or pipe. CSV input is detected for you."},
			{"Excel:", "the downloaded .csv opens in Excel with accents and emoji intact."},
		}},
	{Slug: "timestamp", Name: "Timestamp Converter", Group: "Time and numbers", Icon: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
		Title: "Unix Timestamp Converter – Epoch to Date, Free | DevShire",
		Desc:  "Convert Unix timestamps (seconds to nanoseconds, .NET ticks, Excel) to dates in any time zone and back. Reads ObjectId and ULID times, and annotates logs.",
		Blurb: "Unix time to date and back, in UTC and your time zone.",
		Help: []help{
			{"Any format:", "paste a Unix time, a date like 2026-11-27 14:30, or a MongoDB ObjectId, ULID or UUID v1/v7."},
			{"Units:", "detected from the number of digits; pick .NET ticks, FILETIME or Excel yourself."},
			{"Time zone:", "dates without one are read in it; add more cities under Same moment in."},
			{"Logs:", "Annotate a log adds the readable time after every timestamp in pasted text."},
		}},
	{Slug: "timezone", Name: "Time Zone Converter", Group: "Time and numbers", Icon: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
		Title: "Time Zone Converter and Meeting Planner – World Clock | DevShire",
		Desc:  "Convert a time between cities and time zones, with daylight saving handled. Add cities and see the hours when everyone is at work. Runs in your browser.",
		Blurb: "See one time in many cities, and find hours that suit everyone.",
		Help: []help{
			{"Any city:", "search 400+ time zones by city, country or a short name like PST or IST."},
			{"Daylight saving:", "each city's offset is worked out for the date you pick."},
			{"Planner:", "green hours are 9:00 to 18:00 in each city. Click an hour to pick it."},
		}},
	{Slug: "cron", Name: "Cron Explainer", Group: "Time and numbers", Icon: "M12 7v5l3 2M3 12a9 9 0 1 0 2.6-6.4L3 8M3 3v5h5",
		Title: "Cron Expression Explainer – Next Run Times | DevShire",
		Desc:  "Read Unix, Quartz, Spring and AWS cron schedules in plain English, with next runs in any time zone, daylight-saving flags and the same schedule in the other formats.",
		Blurb: "Read a cron schedule in plain English, with its next runs.",
		Help: []help{
			{"Formats:", "Unix cron, Quartz, Spring and AWS EventBridge; detected, or pick one."},
			{"Symbols:", "* every, 1-5 range, */15 every 15th, 1,15 list; L, W, # and ? in Quartz and AWS."},
			{"Runs in:", "the time zone the job runs in. Runs at a daylight-saving change are flagged."},
			{"Convert:", "the same schedule in the other formats, weekday numbers fixed."},
		}},
	{Slug: "curl", Name: "cURL to Code", Group: "Code", Icon: "M4 17l6-5-6-5M12 19h8",
		Title: "cURL to Code Converter – fetch, Python, Go, Java, C#, PHP | DevShire",
		Desc:  "Turn a curl command or fetch call into the same request in 11 languages: fetch, axios, Python, Go, PHP, Java, C#, Rust and more. Hide secrets before you share.",
		Blurb: "Turn a curl command into fetch, Python or Go code.",
		Help: []help{
			{"From Chrome:", "Network tab → right-click a request → Copy → Copy as cURL, Copy as fetch or Copy as PowerShell."},
			{"Reads:", "-X, -H, -d, --data-raw, --json, -F, -u, -b, -A, -G, -L, -m, --connect-timeout, --compressed, -k and more."},
			{"Hide secrets:", "swaps tokens, cookies, passwords and API keys for [hidden] so the code is safe to paste into a chat or ticket."},
			{"Private:", "the command is converted in your browser, so tokens in it stay with you."},
		}},
	{Slug: "sql", Name: "SQL Formatter", Group: "Code", Icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
		Title: "SQL Formatter – Format and Beautify SQL Online | DevShire",
		Desc:  "Format messy SQL into clean, indented queries for PostgreSQL, MySQL, SQLite, SQL Server, BigQuery or Snowflake, and spot unclosed strings. Runs in your browser.",
		Blurb: "Lay out messy SQL one clause per line, or minify it.",
		Help: []help{
			{"Layout:", "each clause (SELECT, FROM, WHERE…) starts a line; subqueries are indented; CASE gets one WHEN per line; CREATE TABLE one column per line."},
			{"Dialect:", "reads [names], GO, # comments, backslash strings, $$ bodies and Snowflake paths the way your database does."},
			{"Options:", "UPPER or lower keywords, 2 or 4 spaces or tabs, Strip comments, or Minify to one line."},
			{"Hints:", "an unclosed string, bracket or comment, a stray ) or a CASE without END is shown with its line and column."},
			{"Private:", "queries are formatted in your browser and never uploaded."},
		}},
	{Slug: "color", Name: "Color Converter", Group: "Code", Icon: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 15a3 3 0 0 0 3 3",
		Title: "Color Converter – HEX, RGB, HSL, OKLCH, LAB and P3 | DevShire",
		Desc:  "Convert any CSS color between HEX, RGB, HSL, OKLCH, LAB and Display P3, check text contrast, and get a 50 to 950 shade scale as CSS variables. Runs in your browser.",
		Blurb: "Convert HEX, RGB and HSL, and check text contrast.",
		Help: []help{
			{"Any format:", "HEX, rgb(), hsl(), hwb(), oklch(), oklab(), lab(), lch(), color(display-p3 …) or a name like teal. Use the picker, or Pick from screen in Chrome and Edge."},
			{"Gamut:", "a color outside sRGB is flagged; HEX, RGB, HSL and HWB then give the nearest sRGB color, the CSS way."},
			{"Contrast:", "check against any second color, either way round with Swap, for body text, large text and icons (WCAG)."},
			{"Shades:", "an 11-step scale from 50 to 950 on OKLCH lightness; copy it as CSS variables, in HEX or OKLCH."},
		}},
	{Slug: "json-ts", Name: "JSON to TypeScript", Group: "Data", Icon: "M3 3h18v18H3zM7 11h6M10 11v7M20 11.5a2.5 2.5 0 0 0-4 .5c0 2.5 4 1.5 4 4a2.5 2.5 0 0 1-4 .5",
		Title: "JSON to TypeScript – Interfaces from JSON, Online | DevShire",
		Desc:  "Paste JSON and get TypeScript interfaces, types or a Zod schema. Objects in arrays are merged, and fields missing from some become optional. Runs in your browser.",
		Blurb: "Turn sample JSON into TypeScript interfaces.",
		Help: []help{
			{"Nested objects:", "each one gets its own interface, named after its key."},
			{"Arrays:", "all items are merged into one type; a field missing from some items is marked optional (?)."},
			{"Root name:", "choose the name of the top type, such as User or ApiResponse."},
			{"Zod:", "get a schema that checks data at run time, with the type taken from it."},
		}},
	{Slug: "uuid", Name: "UUID Generator", Group: "Data", Icon: "M3 5h18v14H3zM7 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 16c.6-1.6 1.8-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 14h3",
		Title: "UUID Generator – v4 and v7, Bulk, Online | DevShire",
		Desc:  "Generate v4, time-ordered v7 or name-based v5 UUIDs and ULIDs in bulk, and inspect any UUID or ULID: version, time and a colored layout. Runs in your browser.",
		Blurb: "Make v4 or v7 UUIDs in bulk, and inspect any UUID.",
		Help: []help{
			{"v4 or v7:", "v4 is fully random; v7 starts with the time, so it sorts well as a database key."},
			{"v5 and ULID:", "v5 gives the same UUID for the same name every time; a ULID is a shorter ID that sorts by time."},
			{"Bulk:", "make up to 1,000 at once, in braces, quotes, upper case or without hyphens, as lines, commas or JSON."},
			{"Inspect:", "paste a UUID or ULID to see its version, its time, its node and which part is which."},
		}},
	{Slug: "base64", Name: "Base64 Encoder", Group: "Text", Icon: "M4 7V5h16v2M9 19h6M12 5v14",
		Title: "Base64 Encode and Decode – Text, Files, Images, Free | DevShire",
		Desc:  "Encode text, files and images to Base64 or a data URI, and decode Base64 back to text or a downloadable file. Full UTF-8 and URL-safe support. Runs in your browser.",
		Blurb: "Text, files and images to Base64 and data URIs, and back.",
		Help: []help{
			{"UTF-8:", "emoji and any language encode correctly."},
			{"URL-safe:", "uses - and _ instead of + and /, without = padding (as in JWTs)."},
			{"Forgiving decode:", "spaces, line breaks and missing padding are fine."},
		}},
	{Slug: "url", Name: "URL Encoder", Group: "Text", Icon: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1",
		Title: "URL Encode and Decode – Query Parameters, Punycode | DevShire",
		Desc:  "Percent-encode or decode URLs in four styles, edit query parameters in a table, catch double encoding and spot look-alike domains. Runs in your browser.",
		Blurb: "Percent-encode or decode URLs and see every query parameter.",
		Help: []help{
			{"Four styles:", "one value, whole URL (keeps : / ? & =), form (+ for spaces) or strict RFC 3986."},
			{"Edit parameters:", "change, add or remove query parameters and copy the rebuilt URL."},
			{"Double encoding:", "spots %2520 and decodes one more layer when you ask."},
			{"Look-alikes:", "international hosts are shown as read and as punycode, with a warning for letters that only look Latin."},
		}},
	{Slug: "jwt", Name: "JWT Decoder", Group: "Security", Icon: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
		Title: "JWT Decoder, Verifier and Generator – Decode, Check, Sign | DevShire",
		Desc:  "Decode a JWT, check its signature with a secret, PEM, certificate or JWKS, or sign a new HS256 token. Warns about alg none and key confusion. Stays on your device.",
		Blurb: "Read a token, check its signature and spot unsafe claims.",
		Help: []help{
			{"Decoded, not verified:", "checking the signature needs the secret key, which should never leave your server."},
			{"Times:", "exp, iat and nbf are shown as dates, with whether the token has expired."},
			{"Create:", "sign a new HS256, HS384 or HS512 token with a secret. The secret is never saved."},
			{"Private:", "tokens are decoded on your device and never sent anywhere."},
		}},
	{Slug: "hash", Name: "Hash Generator", Group: "Security", Icon: "M5 9h14M5 15h14M10 4 8 20M16 4l-2 16",
		Title: "SHA-256 Hash Generator – Files, HMAC, MD5, Checksums | DevShire",
		Desc:  "Hash text or files with SHA-256, SHA-512, SHA-1, MD5 and CRC32, make HMACs and SRI values, and check a download against its checksum. Files never leave your browser.",
		Blurb: "SHA-256 and more for text or files, HMAC and checksum checks.",
		Help: []help{
			{"All at once:", "every hash updates as you type. Text is hashed as UTF-8."},
			{"Compare:", "paste a hash you expect and the matching row turns green."},
			{"No MD5:", "MD5 is broken and browsers don't include it; use SHA-256."},
		}},
	{Slug: "password", Name: "Password Generator", Group: "Security", Icon: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2",
		Title: "Password Generator – Random, Passphrase and PIN | DevShire",
		Desc:  "Generate strong random passwords, passphrases or PINs in your browser. Set the symbols a site allows and see the strength in bits. Nothing is sent or saved.",
		Blurb: "Make strong random passwords that never leave your device.",
		Help: []help{
			{"Secure:", "uses your browser's cryptographic random generator, not Math.random. Nothing is sent, saved or put in the link."},
			{"Three kinds:", "random passwords of 4 to 128 characters, passphrases of 3 to 12 words, or PINs."},
			{"Site rules:", "type the symbols a site allows, or characters to leave out; every kind you tick still appears."},
			{"Honest strength:", "shown in bits of randomness, worked out from the settings, not guessed from the result."},
		}},
	{Slug: "ssh-key", Name: "SSH Key Generator", Group: "Security", Icon: "M19 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 11l-8 8M7 16l2 2M5 18l2 2",
		Title: "SSH Key Generator – Ed25519 Keys Made in Your Browser | DevShire",
		Desc:  "Make an Ed25519 SSH key pair in OpenSSH format, with its SHA256 fingerprint, ready for GitHub or ssh-copy-id. Keys are made on your device, never saved or uploaded.",
		Blurb: "Ed25519 key pairs for SSH and GitHub, made on your device.",
		Help: []help{
			{"Ed25519:", "the key type GitHub and OpenSSH recommend. The files match what ssh-keygen -t ed25519 writes."},
			{"Private:", "keys are made by your browser's Web Crypto. They are never saved, sent or put in the address bar."},
			{"Passphrase:", "add one after you save the key with ssh-keygen -p; the steps are under How to use it."},
		}},
	{Slug: "certificate", Name: "Certificate Decoder", Group: "Security", Icon: "M5 3h14v12H5zM8 7h8M8 10h5M15 15v6l-2-1.5-2 1.5v-6",
		Title: "SSL Certificate Decoder – Read X.509 PEM, Expiry, SANs | DevShire",
		Desc:  "Decode an SSL/TLS certificate or a chain: who it is for, who issued it, expiry, SAN names, key size and SHA-256 fingerprint. Read in your browser, never uploaded.",
		Blurb: "Read a PEM certificate: names, issuer, expiry and fingerprints.",
		Help: []help{
			{"Chains:", "paste several certificates at once and each one is shown in order."},
			{"Warnings:", "expired, not yet valid, SHA-1 or MD5 signatures and RSA keys under 2048 bits are flagged."},
			{"Files:", "open a .pem, .crt or .cer file, text or binary (DER). It is read on your device."},
		}},
	{Slug: "number-base", Name: "Number Base Converter", Group: "Time and numbers", Icon: "M5 4h2v7M5 11h4M15 4a2 2 0 0 1 2 2v3a2 2 0 0 1-4 0V6a2 2 0 0 1 2-2zM15 13h2v7M15 20h4M7 13a2 2 0 0 1 2 2v3a2 2 0 0 1-4 0v-3a2 2 0 0 1 2-2z",
		Title: "Number Base Converter – Binary, Hex, Decimal, Octal | DevShire",
		Desc:  "Convert numbers between binary, octal, decimal, hex and any base from 2 to 36. See two's complement, a clickable bit grid and IEEE 754 floats. Runs in your browser.",
		Blurb: "Convert between binary, octal, decimal and hex.",
		Help: []help{
			{"Any size:", "numbers far beyond 64 bits convert exactly."},
			{"Prefixes:", "0x, 0b and 0o are understood, and spaces, commas and _ are ignored."},
			{"Any base:", "from 2 to 36, with optional digit grouping and upper case."},
			{"Width:", "pick 8 to 128 bits to see the signed and unsigned value and the bytes in both orders; click any bit to flip it."},
			{"Floating point:", "type 0.1 to see the exact value a float stores and how far it is from what you typed."},
		}},
	{Slug: "byte-size", Name: "Byte Size Converter", Group: "Time and numbers", Icon: "M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01",
		Title: "Byte Size Converter – KB, MB, GB vs KiB, MiB, GiB | DevShire",
		Desc:  "Convert file sizes between bytes, KB, MB, GB, TB and KiB, MiB, GiB, plus bits for network speeds. Shows why a 1 TB drive reads as 931 GiB. Runs in your browser.",
		Blurb: "Bytes, KB, MB, GB and KiB, MiB, GiB, side by side.",
		Help: []help{
			{"1000 or 1024:", "kB, MB, GB count in 1000s (disks, networks); KiB, MiB, GiB count in 1024s (memory). Tick the box to read MB as 1024s, like Windows does."},
			{"Bits:", "Mb, Mbit and Mbps are megabits, so they are divided by 8."},
		}},
	{Slug: "regex", Name: "Regex Tester", Group: "Code", Icon: "M17 3v10M12.7 5.5l8.6 5M12.7 10.5l8.6-5M4 21a2 2 0 1 0 0-.01",
		Title: "Regex Tester – Explain, Test and Port to Python, Go, Java | DevShire",
		Desc:  "Test regular expressions live with a plain-English explanation, test cases, and the same pattern ready for Python, Go, Java and .NET. Runs in your browser.",
		Blurb: "Highlight matches, see capture groups and preview a replace.",
		Help: []help{
			{"Explained:", "every part of the pattern in plain words, nested the way the groups nest."},
			{"Tests:", "list lines that should and should not match; each change shows which ones still pass."},
			{"Other languages:", "copy the pattern as Python, Go, Java or .NET code, with what behaves differently there."},
			{"Paste and share:", "paste /pattern/flags or a quoted string from code; Copy link keeps everything after the #, so our server never sees it."},
		}},
	{Slug: "case", Name: "Case Converter", Group: "Text", Icon: "M3 18 7 6l4 12M4.5 14h5M15 12.5a3 3 0 1 1 0 4.5V10",
		Title: "Case Converter – camelCase, snake_case, kebab-case | DevShire",
		Desc:  "Convert text to camelCase, PascalCase, snake_case, CONSTANT_CASE, kebab-case, Title Case and more, all at once. Runs in your browser.",
		Blurb: "camelCase, snake_case, kebab-case and more, all at once.",
		Help: []help{
			{"Any input:", "understands spaces, underscores, hyphens and camelCase."},
			{"Many lines:", "each line is converted on its own, so you can paste a list."},
		}},
	{Slug: "words", Name: "Word Counter", Group: "Text", Icon: "M4 6h16M4 10h16M4 14h10M4 18h7",
		Title: "Word Counter – Words, Characters, Reading Time | DevShire",
		Desc:  "Count words, characters, sentences and paragraphs, with reading and speaking time and your most used words. Runs in your browser.",
		Blurb: "Words, characters, sentences and reading time.",
		Help: []help{
			{"Counts:", "characters with and without spaces, words, sentences, paragraphs and lines."},
			{"Time:", "reading at 200 words a minute, speaking at 130."},
		}},
	{Slug: "markdown", Name: "Markdown Preview", Group: "Code", Icon: "M3 6h18v12H3zM7 15V9l2 2 2-2v6M15 9v6M13 13l2 2 2-2",
		Title: "Markdown Preview – Live Editor Online | DevShire",
		Desc:  "Write Markdown and see it rendered as you type: headings, lists, tables, task lists, code and links. Copy the HTML. Runs in your browser.",
		Blurb: "Write Markdown and see it rendered as you type.",
		Help: []help{
			{"Supports:", "headings, bold, italic, strikethrough, links, images, lists, task lists, tables, quotes and code."},
			{"Safe:", "HTML in your text is shown as text, never run."},
			{"Copy HTML:", "take the rendered HTML for a page or an email."},
		}},
	{Slug: "diff", Name: "Diff Checker", Group: "Text", Href: "/diff", Icon: "M9 3v18M15 3v18M4 3h16v18H4z",
		Blurb: "Compare two texts or files and see every change, word by word.",
		Help: []help{
			{"Line and word changes:", "removed lines are red, added lines green, and the exact words that changed are marked."},
			{"Unchanged parts fold away.", "Click \"unchanged lines\" to show them. Jump between changes with ↑ ↓ or Alt+↑ / Alt+↓."},
			{"Merge:", "the → and ← arrows on a change copy it from one side to the other."},
			{"Ignore text:", "skip parts that always differ, like dates or IDs. Plain text or a regular expression."},
			{"Private:", "the comparison runs on your device. Your text is never sent to a server. Share links keep the text inside the link itself, so we never store it."},
			{"Discuss live:", "opens a DevShire session with the diff, so you can walk a teammate, student or candidate through the changes as you type."},
		}},
	{Slug: "yaml", Name: "YAML to JSON Converter", Group: "Data", Icon: "M4 5l4 5 4-5M8 10v9M15 8h5M15 12h5M15 16h5",
		Title: "YAML to JSON Converter – and JSON to YAML, with Warnings | DevShire",
		Desc:  "Convert YAML to JSON and back. Handles anchors, multi-line text and several documents, and warns about yes, no and 1.10, which change type. Runs in your browser.",
		Blurb: "Turn YAML into JSON and back, and spot values that change type.",
		Help: []help{
			{"Watch out:", "older YAML tools read yes, no, on and off as true or false, and 1.10 as the number 1.1. Put quotes around them to keep them as text."},
			{"Several documents:", "a file with --- between parts becomes a JSON list, one item per part."},
		}},
	{Slug: "subnet", Name: "Subnet Calculator", Group: "Time and numbers", Icon: "M9 3h6v5H9zM12 8v4M5 12h14M5 12v4M19 12v4M12 12v4M3 16h4v5H3zM10 16h4v5h-4zM17 16h4v5h-4z",
		Title: "Subnet Calculator – IPv4 and IPv6 CIDR, Netmask, Host Range | DevShire",
		Desc:  "Find the network, netmask, broadcast and usable host range of any IPv4 or IPv6 CIDR block, and split it into smaller subnets. Runs in your browser.",
		Blurb: "Network, mask and host range for any IPv4 or IPv6 CIDR.",
		Help: []help{
			{"Input:", "type 10.0.0.5/24, 10.0.0.5 255.255.255.0 or an IPv6 address such as 2001:db8::/48."},
			{"/31 and /32:", "a /31 has two usable addresses for a point-to-point link, and a /32 is a single address."},
		}},
	{Slug: "chmod", Name: "Chmod Calculator", Group: "Code", Icon: "M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16",
		Title: "Chmod Calculator – Octal and rwx Linux File Permissions | DevShire",
		Desc:  "Turn chmod numbers like 755 into rwxr-xr-x and back with tick boxes. Explains setuid, setgid and the sticky bit in plain words. Runs in your browser.",
		Blurb: "Read and build Linux file permissions such as 755 or rw-r--r--.",
		Help: []help{
			{"Digits:", "each digit adds read (4), write (2) and run (1). 7 is all three, 5 is read and run, 4 is read only."},
			{"Fourth digit:", "a leading 4, 2 or 1 sets setuid, setgid or the sticky bit."},
		}},
	{Slug: "html-entities", Name: "HTML Entities", Group: "Text", Icon: "M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16",
		Title: "HTML Entity Encoder and Decoder – Escape < > & and Quotes | DevShire",
		Desc:  "Encode text into HTML entities so it shows safely on a page, or decode &amp;, &lt;, &#169; and every named entity back to text. Runs in your browser.",
		Blurb: "Escape text for HTML and decode entities back to text.",
		Help: []help{
			{"Encode:", "turns & < > \" and ' into entities. Tick the box to also write letters such as é as &#xE9;."},
			{"Decode:", "reads every named and numbered entity, such as &nbsp;, &mdash; and &#x1F600;."},
		}},
	{Slug: "escape", Name: "String Escaper", Group: "Text", Icon: "M5 5v4M9 5v4M11 4l4 16",
		Title: "String Escape and Unescape – JSON, SQL, Shell, Regex, CSV | DevShire",
		Desc:  "Escape text for JSON, JavaScript, SQL, shell, regex and CSV strings at once, or turn an escaped string back into plain text. Runs in your browser.",
		Blurb: "Escape text for JSON, SQL, shell, regex and CSV in one go.",
		Help: []help{
			{"Escape:", "shows the text ready to paste inside a string in each language."},
			{"Unescape:", "pick the format the string came from to get the plain text back."},
		}},
	{Slug: "http-status", Name: "HTTP Status Codes", Group: "Code", Icon: "M3 12h4l3-7 4 14 3-7h4",
		Title: "HTTP Status Codes – Search Every Code by Number or Words | DevShire",
		Desc:  "Search every HTTP status code, from 100 Continue to 511, by number or by words, with a short plain note on when each one is used. Runs in your browser.",
		Blurb: "Look up any HTTP status code and what it means.",
		Help: []help{
			{"Search:", "type a code (404), a class (4xx) or words (too many requests)."},
		}},
	{Slug: "jsonpath", Name: "JSONPath Tester", Group: "Data", Icon: "M7 4c-2 0-2 2-2 4s-1 3-2 4c1 1 2 2 2 4s0 4 2 4M17 4c2 0 2 2 2 4s1 3 2 4c-1 1-2 2-2 4s0 4-2 4M10 12h.01M14 12h.01",
		Title: "JSONPath Tester – Run JSONPath Queries and Filters on JSON | DevShire",
		Desc:  "Test JSONPath queries on your JSON: wildcards, deep scan, slices and filters like ?(@.price < 10). See every match with its path. Runs in your browser.",
		Blurb: "Run a JSONPath query on JSON and see every match.",
		Help: []help{
			{"Filters:", "?(@.price < 10), ?(@.tags) and ?(@.name =~ /^a/i) are supported, and combine with && and ||."},
			{"Paths:", "turn on Paths to see where each match sits, ready to paste into code."},
		}},
	{Slug: "json-schema", Name: "JSON Schema Validator", Group: "Data", Icon: "M9 4H6v16h3M15 4h3v16h-3M9 12l2 2 4-4",
		Title: "JSON Schema Validator – Check JSON Against a Schema | DevShire",
		Desc:  "Check JSON against a JSON Schema (draft 2020-12 and 7) and see each error with its path, or make a schema from sample JSON. Runs in your browser.",
		Blurb: "Check JSON against a schema, or make a schema from sample data.",
		Help: []help{
			{"Drafts:", "2020-12, 2019-09 and 7 keywords are checked. A $ref to another URL is listed, never fetched."},
			{"No schema yet?", "paste sample JSON and press Schema from data to get a starting point."},
		}},
	{Slug: "toml", Name: "TOML Converter", Group: "Data", Icon: "M4 6h16M12 6v14M7 20h10",
		Title: "TOML to JSON Converter – and JSON to TOML, with Line Errors | DevShire",
		Desc:  "Convert TOML to JSON and JSON to TOML. Checks TOML 1.0 rules, shows the line of each mistake and keeps dates as written. Runs in your browser.",
		Blurb: "Turn TOML into JSON and back, with the line of every mistake.",
		Help: []help{
			{"Dates:", "TOML dates and times stay as text in JSON, exactly as written."},
			{"Big numbers:", "integers too big for JavaScript are kept whole, not rounded."},
		}},
	{Slug: "xml", Name: "XML Formatter", Group: "Data", Icon: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
		Title: "XML Formatter and Validator – Pretty Print, Minify, XML to JSON | DevShire",
		Desc:  "Format, minify and check XML, and turn it into JSON. Shows the line of each mistake, such as a tag that is never closed. Runs in your browser.",
		Blurb: "Format, minify and check XML, or turn it into JSON.",
		Help: []help{
			{"To JSON:", "attributes become @name, text becomes #text, and repeated tags become a list."},
			{"Safe:", "DTDs are kept as text and never expanded, so entity tricks cannot run."},
		}},
	{Slug: "docker-compose", Name: "Docker Compose Validator", Group: "Code", Icon: "M3 13h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM5 9h3v4H5zM9 9h3v4H9zM13 9h3v4h-3zM9 5h3v4H9z",
		Title: "Docker Compose Validator – Find Mistakes in compose.yaml | DevShire",
		Desc:  "Check a Docker Compose file for typos, port clashes, missing services in depends_on, undeclared volumes and networks, and loops. Runs in your browser.",
		Blurb: "Find typos, port clashes and broken links in a compose file.",
		Help: []help{
			{"What it checks:", "key names, ports, restart values, depends_on, networks, volumes, secrets and configs."},
			{"Not checked:", "whether images exist or build. Run docker compose config for the final word."},
		}},
	{Slug: "log", Name: "Log Analyzer", Group: "Code", Icon: "M4 5h16M4 9h10M4 13h16M4 17h7M17 15l2 2 3-3",
		Title: "Log Analyzer – Count Errors, Find Repeats, Filter Log Lines | DevShire",
		Desc:  "Paste a log to count errors and warnings, find the messages that repeat most, and filter lines by level or text. Reads plain and JSON logs. Runs in your browser.",
		Blurb: "Count errors, find repeats and filter any log.",
		Help: []help{
			{"Formats:", "plain lines with a level word, JSON lines, and stack traces, which stay with the line above."},
			{"Repeats:", "numbers and ids are ignored when grouping, so the same message with a new id counts once."},
		}},
	{Slug: "env", Name: ".env Checker", Group: "Security", Icon: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3",
		Title: ".env File Checker – Find Duplicates, Bad Keys, Convert to JSON | DevShire",
		Desc:  "Check a .env file for duplicate keys, bad names, quoting mistakes and missing ${VARS}, compare it with .env.example, and convert it. Never saved or sent.",
		Blurb: "Check a .env file for mistakes and compare it with the example.",
		Help: []help{
			{"Private:", "the text is never saved and never leaves this page."},
			{"Duplicates:", "when a key is set twice, the last value wins, the same as most loaders."},
		}},
	{Slug: "qr-code", Name: "QR Code Generator", Group: "Text", Icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2",
		Title: "QR Code Generator – Links, Text and Wi-Fi, PNG and SVG | DevShire",
		Desc:  "Make a QR code for a link, any text or a Wi-Fi network. Pick error correction and colors, download a sharp PNG or SVG. Made in your browser.",
		Blurb: "Make a QR code for a link, text or Wi-Fi, as PNG or SVG.",
		Help: []help{
			{"Wi-Fi:", "phones join the network when they scan it. The password is never saved."},
			{"Error correction:", "a higher level still scans when part of the code is dirty or covered, but makes the code denser."},
		}},
	{Slug: "image", Name: "Image Converter", Group: "Code", Icon: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
		Title: "Image Converter – Resize and Compress to WebP, JPEG, PNG | DevShire",
		Desc:  "Convert images to WebP, JPEG or PNG, resize them and set the quality, and see the new file size. Camera and GPS data are removed. Runs in your browser.",
		Blurb: "Convert, resize and compress images to WebP, JPEG or PNG.",
		Help: []help{
			{"Private:", "the image is read in this tab only and never uploaded."},
			{"EXIF:", "saved copies carry no camera details or GPS location."},
		}},
	{Slug: "json-code", Name: "JSON to Code", Group: "Data", Icon: "M8 4H6a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-2M10 12h4",
		Title: "JSON to Go, Python, Rust, Java, C# – Types from JSON | DevShire",
		Desc:  "Paste JSON and get Go structs, Python dataclasses, Rust serde structs, Java records or C# classes, with nested types and optional fields.",
		Blurb: "Turn JSON into Go, Python, Rust, Java or C# types.",
		Help: []help{
			{"Optional:", "a key missing from some items, or null, becomes optional."},
			{"Names:", "keys that are not valid names get a rename tag, so the JSON still maps."},
		}},
	{Slug: "lines", Name: "Line Tools", Group: "Text", Icon: "M4 6h16M4 12h10M4 18h6M17 14v6M14 17l3 3 3-3",
		Title: "Sort Lines, Remove Duplicate Lines, Trim and Reverse | DevShire",
		Desc:  "Sort lines A to Z, by number or length, remove duplicate and empty lines, trim spaces and reverse the order. Counts what changed. Runs in your browser.",
		Blurb: "Sort lines, remove duplicates and empty lines, trim and reverse.",
		Help: []help{
			{"Numbers:", "sorts 9 before 10, which plain A to Z does not."},
			{"Use result:", "puts the result back in the box, to run another step."},
		}},
	{Slug: "fake-data", Name: "Fake Data Generator", Group: "Data", Icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
		Title: "Fake Data Generator – Test Data as JSON, CSV, SQL | DevShire",
		Desc:  "Make realistic test data: names, emails, dates, prices, your own lists. Up to 1000 rows as JSON, CSV, SQL inserts or JSON lines. Runs in your browser.",
		Blurb: "Make test data as JSON, CSV or SQL from a list of fields.",
		Help: []help{
			{"Fields:", "one per line, like email, or price: int, or plan: free|pro to pick from a list."},
			{"New data:", "makes a fresh set. The same fields give the same rows until you click it."},
		}},
	{Slug: "hidden-chars", Name: "Hidden Character Finder", Group: "Text", Icon: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9v6M3 3l18 18",
		Title: "Find Hidden Characters – Zero-Width, Bidi, Look-Alike Letters | DevShire",
		Desc:  "Find zero-width spaces, direction marks (Trojan Source), odd spaces, control characters and look-alike letters in text or code, then clean them out.",
		Blurb: "Find and remove zero-width, bidi and look-alike characters.",
		Help: []help{
			{"Direction marks:", "can make code read differently from how it runs. Remove them from source code."},
			{"Look-alikes:", "a Cyrillic а in a Latin word, as in fake links. Whole words in another script are left alone."},
		}},
	{Slug: "contrast", Name: "Color Contrast Checker", Group: "Code", Icon: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
		Title: "Color Contrast Checker – WCAG AA and AAA, with Fixes | DevShire",
		Desc:  "Check text and background colors against WCAG AA and AAA for body text, large text and icons, and get the closest color that passes.",
		Blurb: "Check WCAG contrast and get the closest color that passes.",
		Help: []help{
			{"AA:", "4.5:1 for body text, 3:1 for large text and icons. AAA asks for 7:1."},
			{"Fix:", "the suggested color keeps the hue and moves only as far as it must."},
		}},
	{Slug: "bcrypt", Name: "Bcrypt Hash and Verify", Group: "Security", Icon: "M7 4 5 20M12 4l-2 16M3 9h11M2 15h10M15 14h6v6h-6zM16.5 14v-2a1.5 1.5 0 0 1 3 0v2",
		Title: "Bcrypt Generator and Checker – Hash and Verify Passwords | DevShire",
		Desc:  "Make a bcrypt hash with the cost you choose, or check whether a password matches a hash. Shows version, cost and salt. Never saved or sent.",
		Blurb: "Make a bcrypt hash, or check a password against one.",
		Help: []help{
			{"Private:", "passwords are never saved and never leave this page."},
			{"Cost:", "each step doubles the time. 10 to 12 is usual today."},
		}},
	{Slug: "user-agent", Name: "User-Agent Parser", Group: "Code", Icon: "M3 5h12v9H3zM6 18h6M9 14v4M17 8h4v12h-4z",
		Title: "User-Agent Parser – Browser, OS and Device from a UA String | DevShire",
		Desc:  "Read any User-Agent: browser, engine, system, device and bots. Paste many lines from a log to count them. Your own browser's client hints too.",
		Blurb: "See the browser, system and device behind a User-Agent.",
		Help: []help{
			{"Logs:", "paste many lines to count each browser and system."},
			{"Frozen:", "browsers hide some versions now, so the real one may be newer."},
		}},
	{Slug: "keycode", Name: "Keyboard Event Viewer", Group: "Code", Icon: "M3 6h18v12H3zM7 10h1M11 10h1M15 10h1M8 14h8",
		Title: "Keycode Finder – JavaScript Key Event Viewer | DevShire",
		Desc:  "Press any key to see event.key, event.code, keyCode, location and modifiers, with a ready if-statement for your JavaScript. Keys are never saved.",
		Blurb: "Press a key to see its key, code and keyCode.",
		Help: []help{
			{"Use:", "event.key for the character, event.code for the physical key."},
			{"Private:", "the keys you press stay on this page and are not saved."},
		}},
	{Slug: "semver", Name: "Semver Range Checker", Group: "Code", Icon: "M6 3v12M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M18 9c0 5-6 4-11 8",
		Title: "Semver Checker – Test npm Version Ranges (^ ~ x) | DevShire",
		Desc:  "Check which versions match an npm range such as ^1.2.0, ~2.3 or >=1 <3. Explains the range, sorts versions and finds the highest match.",
		Blurb: "Check which versions an npm range allows.",
		Help: []help{
			{"^ and ~:", "^ allows new minor versions, ~ only new patches."},
			{"Pre-releases:", "match only when the range names one of the same version."},
		}},
	{Slug: "markdown-table", Name: "Markdown Table Generator", Group: "Text", Icon: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14",
		Title: "Markdown Table Generator – CSV, Excel or JSON to Markdown | DevShire",
		Desc:  "Turn CSV, cells copied from Excel or Google Sheets, or a JSON list into a neat Markdown table. Set alignment, tidy an existing table, or copy it back as CSV.",
		Blurb: "Make a Markdown table from CSV, Excel or JSON.",
		Help: []help{
			{"Excel:", "copy cells and paste them here; tabs work like commas."},
			{"Tidy:", "paste a messy Markdown table to line it up."},
		}},
	{Slug: "css-units", Name: "CSS Unit Converter", Group: "Code", Icon: "M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4",
		Title: "CSS Unit Converter – px to rem, em, vw and clamp() | DevShire",
		Desc:  "Convert px, rem, em, %, pt and vw with your own root size and screen. Build a fluid clamp() size that grows between two screen widths.",
		Blurb: "Convert px to rem and more, and build clamp() sizes.",
		Help: []help{
			{"Sizes:", "font sizes and screen sizes are in px; rem is relative to the root font size."},
			{"clamp():", "grows with the screen and stops at both ends."},
		}},
	{Slug: "hex", Name: "Hex Viewer", Group: "Data", Icon: "M3 4h18v16H3zM7 9h2M11 9h2M15 9h2M7 13h2M11 13h2M15 13h2",
		Title: "Hex Viewer and Converter – Text or File to Hex Dump | DevShire",
		Desc:  "See the bytes of any text or file as a hex dump, or turn hex back into text. Copy them as hex, \\x escapes, a C array or Base64.",
		Blurb: "See the bytes of text or a file, and turn hex into text.",
		Help: []help{
			{"Files:", "open any file; it is read here and never uploaded."},
			{"Formats:", "paste hex with spaces, commas, 0x or \\x."},
		}},
	{Slug: "css", Name: "CSS Formatter", Group: "Code", Icon: "M4 3l1.6 16L12 21l6.4-2L20 3zM8 7h8l-.6 7-3.4 1-3.4-1-.2-2",
		Title: "CSS Formatter and Minifier – Beautify or Minify CSS | DevShire",
		Desc:  "Tidy messy CSS with clean indents, or minify it for production and see how much smaller it gets. Strings, comments and url() stay intact.",
		Blurb: "Tidy CSS, or minify it.",
		Help: []help{
			{"Format:", "one rule per line, one property per line, a blank line between rules."},
			{"Minify:", "drops comments and spaces; /*! licence */ comments are kept."},
		}},
	{Slug: "html", Name: "HTML Formatter", Group: "Code", Icon: "M8 7l-5 5 5 5M16 7l5 5-5 5M10 12h4",
		Title: "HTML Formatter and Minifier – Beautify or Minify HTML | DevShire",
		Desc:  "Indent messy HTML so it is easy to read, or minify it. Short elements stay on one line; pre, textarea, script and style keep their content.",
		Blurb: "Tidy HTML, or minify it.",
		Help: []help{
			{"Safe:", "the HTML is only read as text; nothing in it runs or loads."},
			{"Minify:", "drops comments and spaces between blocks; text spacing is kept."},
		}},
	{Slug: "html-jsx", Name: "HTML to JSX", Group: "Code", Icon: "M8 7l-5 5 5 5M16 7l5 5-5 5M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5",
		Title: "HTML to JSX Converter – Turn HTML or SVG into React | DevShire",
		Desc:  "Paste HTML or SVG and get JSX for React: className, htmlFor, style objects, camelCase attributes, closed tags and an optional component.",
		Blurb: "Turn HTML or SVG into React JSX.",
		Help: []help{
			{"Changes:", "class, for, style, event handlers, SVG attributes, comments and { }."},
			{"Forms:", "value and checked become defaultValue and defaultChecked."},
		}},
	{Slug: "svg", Name: "SVG Optimizer", Group: "Code", Icon: "M3 20l6-12 4 7 2-3 6 8zM16 4a2 2 0 1 0 0 4 2 2 0 1 0 0-4",
		Title: "SVG Optimizer – Make SVG Files Smaller, Copy as Data URI or React | DevShire",
		Desc:  "Shrink SVG files: remove editor leftovers, comments, scripts and unused ids, and round numbers. Copy as SVG, a CSS data URI or a React component.",
		Blurb: "Make SVG files smaller and copy them for CSS or React.",
		Help: []help{
			{"Files:", "open or drop an SVG; it is read here and never uploaded."},
			{"Precision:", "fewer decimals means a smaller file; check the picture after."},
		}},
	{Slug: "gradient", Name: "Gradient & Shadow Generator", Group: "Code", Icon: "M3 3h18v18H3zM3 15L15 3M3 9l6-6M9 21L21 9M15 21l6-6",
		Title: "CSS Gradient and Box Shadow Generator | DevShire",
		Desc:  "Make CSS gradients (linear, radial, conic) and layered box shadows with sliders and a live preview, then copy the CSS.",
		Blurb: "Make CSS gradients and shadows with a live preview.",
		Help: []help{
			{"Gradient:", "pick colours and where each one sits; Surprise me picks two at random."},
			{"Shadow:", "stack up to four layers; Layered looks the most natural."},
		}},
	{Slug: "gitignore", Name: ".gitignore Generator", Group: "Code", Icon: "M6 3v12M6 15a3 3 0 1 0 0 6 3 3 0 1 0 0-6M18 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6M18 9c0 5-12 3-12 6",
		Title: ".gitignore Generator – Node, Python, Go, Java and More | DevShire",
		Desc:  "Pick your languages, frameworks, system and editor to get a ready .gitignore. Rules are merged without repeats. Copy or download it.",
		Blurb: "Make a .gitignore for your project.",
		Help: []help{
			{"Pick:", "click what your project uses; click again to remove it."},
			{"Secrets:", "Env and secrets keeps .env files and keys out of git."},
		}},
	{Slug: "totp", Name: "2FA Code Generator", Group: "Security", Icon: "M7 2h10v20H7zM10 18h4M9.5 8h5M9.5 11.5h5",
		Title: "TOTP 2FA Code Generator and Tester – Authenticator Codes | DevShire",
		Desc:  "Test two-factor login: see the 6-digit code for a secret, check a code, and make a QR code for an authenticator app. The secret is never saved.",
		Blurb: "See and check 2FA codes for a test secret.",
		Help: []help{
			{"Secret:", "paste a Base32 secret or an otpauth:// link, or make a new one."},
			{"Private:", "the secret is never saved or sent; use test secrets."},
		}},
	{Slug: "encrypt", Name: "Text Encryption", Group: "Security", Icon: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2",
		Title: "Encrypt and Decrypt Text with a Password – AES-256 | DevShire",
		Desc:  "Lock text with a password using AES-256-GCM, and unlock it again. It all happens in your browser; nothing is saved or sent.",
		Blurb: "Lock text with a password, and unlock it.",
		Help: []help{
			{"Strength:", "AES-256-GCM with a key made from your password (PBKDF2, 600,000 rounds)."},
			{"Password:", "it is never saved; lose it and the text cannot be recovered."},
		}},
	{Slug: "js", Name: "JavaScript Formatter", Group: "Code", Icon: "M4 4h16v16H4zM10 9v6a2 2 0 0 1-3 1.7M17 9.5a2 2 0 0 0-3 .5c0 2.5 4 1.5 4 4a2 2 0 0 1-3.5 1",
		Title: "JavaScript Formatter and Minifier – Beautify JS and TS | DevShire",
		Desc:  "Tidy or minify JavaScript and TypeScript in your browser. Consistent indent, kept comments, safe line breaks. Your code is never sent anywhere.",
		Blurb: "Tidy or shrink JavaScript and TypeScript.",
		Help: []help{
			{"Format:", "re-indents and spaces the code; comments stay where they were."},
			{"Minify:", "removes spaces and comments but keeps /*! licence */ notes and line breaks that change meaning."},
		}},
	{Slug: "docker-run", Name: "Docker Run to Compose", Group: "Code", Icon: "M3 12h18l-2 7H5zM6 8h4v4H6zM10 8h4v4h-4zM14 4h4v8h-4z",
		Title: "Docker Run to Docker Compose Converter | DevShire",
		Desc:  "Turn docker run commands into a compose.yaml: ports, volumes, env, networks, health checks and more. Works in your browser.",
		Blurb: "Turn docker run commands into compose.yaml.",
		Help: []help{
			{"Many:", "paste several commands to get one file with several services."},
			{"Notes:", "flags that Compose cannot express are listed under the result."},
		}},
	{Slug: "meta", Name: "Meta Tag Generator", Group: "Code", Icon: "M3 12V3h9l9 9-9 9zM7.5 7.5h.01",
		Title: "Meta Tag Generator – SEO, Open Graph and Twitter Cards | DevShire",
		Desc:  "Write title, description, Open Graph and Twitter card tags with a live search and share preview and length checks. Or read them back from a page’s HTML.",
		Blurb: "Write SEO and social preview tags.",
		Help: []help{
			{"Preview:", "shows roughly how search results and shared links will look."},
			{"Read:", "paste a page’s HTML under Read from HTML to edit its tags."},
		}},
	{Slug: "easing", Name: "CSS Easing Editor", Group: "Code", Icon: "M4 20C10 20 14 4 20 4M4 20h.01M20 4h.01",
		Title: "CSS Cubic Bezier Easing Editor | DevShire",
		Desc:  "Drag a cubic-bezier curve, watch it animate next to linear, and copy the CSS transition, animation or Tailwind class.",
		Blurb: "Shape a cubic-bezier curve and copy the CSS.",
		Help: []help{
			{"Handles:", "drag them, or focus one and use the arrow keys."},
			{"Overshoot:", "pull a handle above the box to bounce past the end."},
		}},
	{Slug: "favicon", Name: "Favicon Generator", Group: "Code", Icon: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.5L12 14.8 8.9 16.5l.7-3.5L7 10.6l3.5-.4z",
		Title: "Favicon Generator – ICO, PNG, Apple Touch Icon and Manifest | DevShire",
		Desc:  "Make a favicon from a letter, emoji or picture: favicon.ico, PNG sizes, apple-touch-icon and site.webmanifest in one .zip. Made in your browser.",
		Blurb: "Make every favicon size from a letter or picture.",
		Help: []help{
			{"Zip:", "favicon.ico (16, 32, 48), PNGs, apple-touch-icon, icon-192/512 and site.webmanifest."},
			{"Picture:", "it stays on this page; nothing is uploaded."},
		}},
	{Slug: "palette", Name: "Color Palette Generator", Group: "Code", Icon: "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-7.8-9-7.8zM7.5 11h.01M10.5 7h.01M15 7.5h.01",
		Title: "Color Palette Generator – Tailwind and CSS Shades | DevShire",
		Desc:  "Build 50–950 shade scales for your brand colours in OKLCH and export CSS variables, Tailwind 4 or 3 config, SCSS or JSON.",
		Blurb: "Build shade scales and export them for Tailwind or CSS.",
		Help: []help{
			{"Shades:", "your colour keeps its own step; the rest share its hue."},
			{"Goes with:", "click a matching colour to add it to the palette."},
		}},
	{Slug: "lorem", Name: "Lorem Ipsum Generator", Group: "Text", Icon: "M4 6h16M4 10h16M4 14h16M4 18h10",
		Title: "Lorem Ipsum Generator – Paragraphs, Sentences, Words | DevShire",
		Desc:  "Placeholder text in paragraphs, sentences, words or list items, as plain text or HTML.",
		Blurb: "Placeholder text in any amount.",
		Help: []help{
			{"HTML:", "wraps paragraphs in <p> and list items in <li>."},
			{"New text:", "makes a fresh random set each time."},
		}},
	{Slug: "slug", Name: "Slug Generator", Group: "Text", Icon: "M3 9h18M3 15h4M10 15h4M17 15h4",
		Title: "Slug Generator – URL-Friendly Text | DevShire",
		Desc:  "Turn titles into clean URL slugs: accents removed, symbols dropped, your separator. One per line for many at once.",
		Blurb: "Turn titles into clean URL slugs.",
		Help: []help{
			{"Many:", "put one title per line."},
			{"Max length:", "cuts at a word boundary so slugs never end mid-word."},
		}},
	{Slug: "text-encode", Name: "Text Encoder", Group: "Text", Icon: "M6 4H4v16h2M18 4h2v16h-2M9 9l2-1v8M14 8h2v8h-2z",
		Title: "Text to Binary, Hex, Morse, NATO and More | DevShire",
		Desc:  "See text as binary, hex, octal, Unicode code points, JavaScript escapes, NATO alphabet, Morse code, ROT13 and Roman numerals at once, and decode them back.",
		Blurb: "Text in binary, hex, Morse, NATO and more.",
		Help: []help{
			{"Encode:", "every format at once, each with its own Copy."},
			{"Decode:", "paste any of them; the format is detected for you."},
		}},
	{Slug: "har", Name: "HAR Viewer", Group: "Data", Icon: "M4 6h6M7 10h8M11 14h6M14 18h6",
		Title: "HAR File Viewer and Cleaner – Waterfall and Secrets | DevShire",
		Desc:  "Open a .har file to see requests, sizes, errors and a waterfall, find cookies and tokens it leaks, and download a cleaned copy. Read only in your browser.",
		Blurb: "Read a .har file and clean out its secrets.",
		Help: []help{
			{"Get one:", "browser DevTools, Network panel, Save all as HAR."},
			{"Clean:", "removes cookies, tokens and passwords before you share the file."},
		}},
	{Slug: "csp", Name: "CSP Header Checker", Group: "Security", Icon: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
		Title: "Content Security Policy (CSP) Checker and Builder | DevShire",
		Desc:  "Check a Content-Security-Policy for unsafe values, typos and missing directives, then copy it as a header, meta tag, nginx or Apache line.",
		Blurb: "Check a Content-Security-Policy and fix it.",
		Help: []help{
			{"Start from:", "Strict, Static site and API are safe starting points."},
			{"Report-Only:", "test a policy with the Report-Only header before you enforce it."},
		}},
	{Slug: "http-headers", Name: "HTTP Headers & Basic Auth", Group: "Security", Icon: "M4 5h16v14H4zM4 9h16M8 13h4M8 16h7",
		Title: "Basic Auth Header Generator and HTTP Header Reader | DevShire",
		Desc:  "Make or read an Authorization: Basic header, and paste raw HTTP headers to see what each does, spot weak security headers and copy them as JSON, cURL or fetch.",
		Blurb: "Make Basic auth headers and read raw HTTP headers.",
		Help: []help{
			{"Basic auth:", "only Base64, not encryption; send it over HTTPS only."},
			{"Privacy:", "passwords and pasted headers are never saved or sent."},
		}},
}

func toolBySlug(slug string) *tool {
	for _, t := range tools {
		if t.Slug == slug && t.Href == "" {
			return t
		}
	}
	return nil
}

type toolGroup struct {
	Name  string
	Tools []*tool
}

type toolPage struct {
	Tool   *tool
	Groups []toolGroup
}

var (
	toolTmpl = parseTmpl("tool.html")
	diffTmpl = parseTmpl("tool.html", "diff.html").Lookup("diff.html")
)

// liveTools have a Share live button, which starts a session with a request to
// /api/rooms. Every other tool page may not make network requests at all.
var liveTools = map[string]bool{"json": true, "sql": true, "markdown": true}

// Locked says the page is served with connect-src 'none' (see toolHandler);
// tool.html marks it with data-locked so the status bar can say so.
func (t *tool) Locked() bool { return !liveTools[t.Slug] }

func toolHandler(w http.ResponseWriter, r *http.Request) {
	var t *tool
	if slug := r.PathValue("slug"); slug != "" {
		if t = toolBySlug(slug); t == nil {
			http.NotFound(w, r)
			return
		}
	}
	if t == nil || t.Locked() {
		// Fetch, XHR, WebSocket, EventSource and beacons are all blocked, so the page can't send what you paste.
		w.Header().Set("Content-Security-Policy", csp+"; connect-src 'none'")
	}
	render(w, toolTmpl, t)
}

// diffHandler renders the diff checker with the shared guide and footer.
func diffHandler(w http.ResponseWriter, _ *http.Request) {
	for _, t := range tools {
		if t.Slug == "diff" {
			render(w, diffTmpl, t)
			return
		}
	}
}

func render(w http.ResponseWriter, tmpl *template.Template, t *tool) {
	data := toolPage{Tool: t}
	for _, g := range toolGroups {
		tg := toolGroup{Name: g}
		for _, x := range tools {
			if x.Group == g {
				tg.Tools = append(tg.Tools, x)
			}
		}
		data.Groups = append(data.Groups, tg)
	}
	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, data); err != nil {
		log.Printf("tool page: %v", err)
		http.Error(w, "page error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Write(buf.Bytes())
}

// siteUpdated is the sitemap's <lastmod>: set it to the release date whenever pages change.
const siteUpdated = "2026-12-18"

// sitemapXML lists the public pages, including every tool.
func sitemapXML() string {
	s := `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`
	for _, p := range []string{"/", "/diff", "/tools"} {
		s += "<url><loc>https://devshire.in" + p + "</loc><lastmod>" + siteUpdated + "</lastmod></url>"
	}
	for _, t := range tools {
		if t.Href == "" {
			s += "<url><loc>https://devshire.in/tools/" + t.Slug + "</loc><lastmod>" + siteUpdated + "</lastmod></url>"
		}
	}
	return s + "<url><loc>https://devshire.in/privacy</loc><lastmod>" + siteUpdated + "</lastmod></url></urlset>"
}
