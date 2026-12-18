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
const siteUpdated = "2026-12-15"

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
