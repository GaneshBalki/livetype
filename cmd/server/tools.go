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

var toolGroups = []string{"Data", "Code", "Encode", "Text"}

var tools = []*tool{
	{Slug: "json", Name: "JSON Formatter", Group: "Data", Icon: "M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1",
		Title: "JSON Formatter and Validator – Online, Free | DevShire",
		Desc:  "Format, validate and minify JSON in your browser. Pinpoints the line and column of any error, sorts keys, and never uploads your data.",
		Blurb: "Format, validate and minify JSON. Errors point to the exact line.",
		Help: []help{
			{"Format or minify:", "pretty-print with 2 spaces, 4 spaces or tabs, or squeeze it onto one line."},
			{"Errors:", "invalid JSON shows the line and column of the problem."},
			{"Sort keys:", "orders every object's keys A to Z, handy before comparing two files."},
			{"Private:", "everything runs on your device. Nothing is uploaded."},
		}},
	{Slug: "json-compare", Name: "JSON Compare", Group: "Data", Icon: "M8 3H6a2 2 0 0 0-2 2v4l-2 3 2 3v4a2 2 0 0 0 2 2h2M16 3h2a2 2 0 0 1 2 2v4l2 3-2 3v4a2 2 0 0 1-2 2h-2M9 10h6M9 14h6",
		Title: "JSON Compare – Diff Two JSON Files Online | DevShire",
		Desc:  "Compare two JSON documents and see every added, removed and changed value by its path. Key order and spacing are ignored. Runs in your browser.",
		Blurb: "See what changed between two JSON files, path by path.",
		Help: []help{
			{"Data, not text:", "key order, spacing and line breaks are ignored; only real changes show."},
			{"Paths:", "each change has a path like .order.items[0].qty that you can copy."},
			{"Lists:", "list items are compared by position."},
		}},
	{Slug: "json-csv", Name: "JSON to CSV", Group: "Data", Icon: "M3 5h18v14H3zM3 10h18M3 15h18M9 5v14",
		Title: "JSON to CSV Converter – and CSV to JSON, Online | DevShire",
		Desc:  "Convert a JSON array to CSV, or CSV back to JSON. Nested objects become dotted columns, and quotes and commas are handled. Download the file.",
		Blurb: "Turn JSON into a CSV file for Excel, or CSV into JSON.",
		Help: []help{
			{"Nested data:", "user.name becomes its own column; lists are kept as JSON text in one cell."},
			{"Separators:", "comma, semicolon, tab or pipe. CSV input is detected for you."},
			{"Excel:", "the downloaded .csv opens in Excel with accents and emoji intact."},
		}},
	{Slug: "timestamp", Name: "Timestamp Converter", Group: "Data", Icon: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
		Title: "Unix Timestamp Converter – Epoch to Date, Free | DevShire",
		Desc:  "Convert Unix timestamps (seconds, milliseconds, microseconds) to dates and back. Shows UTC, your local time, ISO 8601 and how long ago.",
		Blurb: "Unix time to date and back, in UTC and your time zone.",
		Help: []help{
			{"Any format:", "paste seconds, milliseconds, microseconds, an ISO date or a date like 2026-11-27 14:30."},
			{"Units:", "the unit is detected from the number of digits."},
			{"Now:", "the current time ticks at the top. Click a value to copy it."},
		}},
	{Slug: "timezone", Name: "Time Zone Converter", Group: "Data", Icon: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
		Title: "Time Zone Converter and Meeting Planner – World Clock | DevShire",
		Desc:  "Convert a time between cities and time zones, with daylight saving handled. Add cities and see the hours when everyone is at work. Runs in your browser.",
		Blurb: "See one time in many cities, and find hours that suit everyone.",
		Help: []help{
			{"Any city:", "search 400+ time zones by city, country or a short name like PST or IST."},
			{"Daylight saving:", "each city's offset is worked out for the date you pick."},
			{"Planner:", "green hours are 9:00 to 18:00 in each city. Click an hour to pick it."},
		}},
	{Slug: "cron", Name: "Cron Explainer", Group: "Data", Icon: "M12 7v5l3 2M3 12a9 9 0 1 0 2.6-6.4L3 8M3 3v5h5",
		Title: "Cron Expression Explainer – Next Run Times | DevShire",
		Desc:  "Paste a cron schedule and read it in plain English, with the next run times in your time zone or UTC. Handles ranges, steps, names and @daily.",
		Blurb: "Read a cron schedule in plain English, with its next runs.",
		Help: []help{
			{"Five fields:", "minute, hour, day of month, month and day of week."},
			{"Symbols:", "* means every, 1-5 is a range, */15 is every 15th, 1,15 is a list."},
			{"Time zone:", "next runs show in your time or in UTC, which most servers use."},
		}},
	{Slug: "curl", Name: "cURL to Code", Group: "Code", Icon: "M4 17l6-5-6-5M12 19h8",
		Title: "cURL to Code Converter – fetch, Python, Go | DevShire",
		Desc:  "Paste a curl command and get the same request as JavaScript fetch, Python requests or Go net/http. Headers, JSON bodies, forms and auth included.",
		Blurb: "Turn a curl command into fetch, Python or Go code.",
		Help: []help{
			{"From Chrome:", "Network tab → right-click a request → Copy → Copy as cURL (bash or cmd)."},
			{"Reads:", "-X, -H, -d, --data-raw, --json, -F, -u, -b, -A, -G, -k and more."},
			{"Private:", "the command is converted in your browser, so tokens in it stay with you."},
		}},
	{Slug: "sql", Name: "SQL Formatter", Group: "Code", Icon: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
		Title: "SQL Formatter – Format and Beautify SQL Online | DevShire",
		Desc:  "Format messy one-line SQL into clean, indented queries, or minify it back to one line. Pick keyword case and indent. Runs in your browser.",
		Blurb: "Lay out messy SQL one clause per line, or minify it.",
		Help: []help{
			{"Layout:", "each clause (SELECT, FROM, WHERE…) starts a line; subqueries are indented."},
			{"Options:", "UPPER or lower keywords, 2 or 4 spaces or tabs, or Minify to one line."},
			{"Private:", "queries are formatted in your browser and never uploaded."},
		}},
	{Slug: "color", Name: "Color Converter", Group: "Code", Icon: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 15a3 3 0 0 0 3 3",
		Title: "Color Converter – HEX, RGB and HSL, Online | DevShire",
		Desc:  "Convert colors between HEX, RGB and HSL, with transparency and CSS color names, and check contrast with white and black text. Runs in your browser.",
		Blurb: "Convert HEX, RGB and HSL, and check text contrast.",
		Help: []help{
			{"Any format:", "type #16794a, rgb(22 121 74), hsl(152, 69%, 28%) or a name like teal, or use the picker."},
			{"Transparency:", "8-digit HEX and rgba/hsla keep their alpha."},
			{"Contrast:", "see if white or black text is readable on the color (WCAG AA and AAA)."},
		}},
	{Slug: "json-ts", Name: "JSON to TypeScript", Group: "Code", Icon: "M3 3h18v18H3zM7 11h6M10 11v7M20 11.5a2.5 2.5 0 0 0-4 .5c0 2.5 4 1.5 4 4a2.5 2.5 0 0 1-4 .5",
		Title: "JSON to TypeScript – Interfaces from JSON, Online | DevShire",
		Desc:  "Paste JSON and get TypeScript interfaces. Objects in arrays are merged, and fields missing from some of them become optional. Runs in your browser.",
		Blurb: "Turn sample JSON into TypeScript interfaces.",
		Help: []help{
			{"Nested objects:", "each one gets its own interface, named after its key."},
			{"Arrays:", "all items are merged into one type; a field missing from some items is marked optional (?)."},
			{"Root name:", "choose the name of the top type, such as User or ApiResponse."},
		}},
	{Slug: "uuid", Name: "UUID Generator", Group: "Data", Icon: "M3 5h18v14H3zM7 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 16c.6-1.6 1.8-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 14h3",
		Title: "UUID Generator – v4 and v7, Bulk, Online | DevShire",
		Desc:  "Generate random v4 or time-ordered v7 UUIDs, one or thousands at once, and check any UUID's version and time. Runs in your browser.",
		Blurb: "Make v4 or v7 UUIDs in bulk, and inspect any UUID.",
		Help: []help{
			{"v4 or v7:", "v4 is fully random; v7 starts with the time, so it sorts well as a database key."},
			{"Bulk:", "make up to 1,000 at once, in upper case or without hyphens."},
			{"Inspect:", "paste a UUID to see its version, and its time if it has one."},
		}},
	{Slug: "base64", Name: "Base64 Encoder", Group: "Encode", Icon: "M4 7V5h16v2M9 19h6M12 5v14",
		Title: "Base64 Encode and Decode – Online, Free | DevShire",
		Desc:  "Encode text to Base64 or decode Base64 to text, with full UTF-8 and URL-safe support. Runs in your browser.",
		Blurb: "Encode and decode Base64, with UTF-8 and URL-safe mode.",
		Help: []help{
			{"UTF-8:", "emoji and any language encode correctly."},
			{"URL-safe:", "uses - and _ instead of + and /, without = padding (as in JWTs)."},
			{"Forgiving decode:", "spaces, line breaks and missing padding are fine."},
		}},
	{Slug: "url", Name: "URL Encoder", Group: "Encode", Icon: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1",
		Title: "URL Encode and Decode – Online, Free | DevShire",
		Desc:  "Percent-encode or decode URLs and query strings, and see a URL split into its parts and parameters. Runs in your browser.",
		Blurb: "Percent-encode or decode URLs and see every query parameter.",
		Help: []help{
			{"Component or full URL:", "encode a single value (everything special is escaped) or a whole URL (keeps : / ? & =)."},
			{"Parts:", "a full URL is split into host, path and each query parameter, decoded."},
			{"+ as space:", "form data uses + for spaces; turn this on to decode it."},
		}},
	{Slug: "jwt", Name: "JWT Decoder", Group: "Encode", Icon: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
		Title: "JWT Decoder – Decode JSON Web Tokens Online | DevShire",
		Desc:  "Decode a JWT to read its header and payload, with expiry and issue times as real dates. The token never leaves your browser.",
		Blurb: "Read a token's header and payload, with expiry as a real date.",
		Help: []help{
			{"Decoded, not verified:", "checking the signature needs the secret key, which should never leave your server."},
			{"Times:", "exp, iat and nbf are shown as dates, with whether the token has expired."},
			{"Private:", "tokens are decoded on your device and never sent anywhere."},
		}},
	{Slug: "hash", Name: "Hash Generator", Group: "Encode", Icon: "M5 9h14M5 15h14M10 4 8 20M16 4l-2 16",
		Title: "SHA-256 Hash Generator – SHA-1, SHA-512, Online | DevShire",
		Desc:  "Hash text with SHA-1, SHA-256, SHA-384 and SHA-512 at once, and compare against a hash you already have. Runs in your browser.",
		Blurb: "SHA-1, SHA-256, SHA-384 and SHA-512 of any text.",
		Help: []help{
			{"All at once:", "every hash updates as you type. Text is hashed as UTF-8."},
			{"Compare:", "paste a hash you expect and the matching row turns green."},
			{"No MD5:", "MD5 is broken and browsers don't include it; use SHA-256."},
		}},
	{Slug: "password", Name: "Password Generator", Group: "Encode", Icon: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2",
		Title: "Password Generator – Strong and Random, Online | DevShire",
		Desc:  "Generate strong random passwords in your browser. Choose the length and characters, skip look-alikes and see the strength. Nothing leaves your device.",
		Blurb: "Make strong random passwords that never leave your device.",
		Help: []help{
			{"Secure:", "uses your browser's cryptographic random generator, not Math.random."},
			{"Your rules:", "4 to 64 characters, with at least one of each kind you choose."},
			{"Look-alikes:", "leave out I, l, 1, O and 0 for passwords you have to read or type."},
		}},
	{Slug: "number-base", Name: "Number Base Converter", Group: "Encode", Icon: "M5 4h2v7M5 11h4M15 4a2 2 0 0 1 2 2v3a2 2 0 0 1-4 0V6a2 2 0 0 1 2-2zM15 13h2v7M15 20h4M7 13a2 2 0 0 1 2 2v3a2 2 0 0 1-4 0v-3a2 2 0 0 1 2-2z",
		Title: "Number Base Converter – Binary, Hex, Decimal, Octal | DevShire",
		Desc:  "Convert numbers between binary, octal, decimal, hex and any base from 2 to 36. Works with very large numbers and 0x, 0b and 0o prefixes. Runs in your browser.",
		Blurb: "Convert between binary, octal, decimal and hex.",
		Help: []help{
			{"Any size:", "numbers far beyond 64 bits convert exactly."},
			{"Prefixes:", "0x, 0b and 0o are understood, and spaces, commas and _ are ignored."},
			{"Any base:", "from 2 to 36, with optional digit grouping and upper case."},
		}},
	{Slug: "regex", Name: "Regex Tester", Group: "Text", Icon: "M17 3v10M12.7 5.5l8.6 5M12.7 10.5l8.6-5M4 21a2 2 0 1 0 0-.01",
		Title: "Regex Tester – Test Regular Expressions Online | DevShire",
		Desc:  "Test regular expressions live: matches highlighted in your text, every capture group listed, and a replace preview. Runs in your browser.",
		Blurb: "Highlight matches, see capture groups and preview a replace.",
		Help: []help{
			{"Flags:", "g finds all matches, i ignores case, m makes ^ and $ work per line, s lets . match new lines."},
			{"Groups:", "each match lists its numbered and named groups."},
			{"Replace:", "use $1 or $<name> to insert a group."},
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
	{Slug: "markdown", Name: "Markdown Preview", Group: "Text", Icon: "M3 6h18v12H3zM7 15V9l2 2 2-2v6M15 9v6M13 13l2 2 2-2",
		Title: "Markdown Preview – Live Editor Online | DevShire",
		Desc:  "Write Markdown and see it rendered as you type: headings, lists, tables, task lists, code and links. Copy the HTML. Runs in your browser.",
		Blurb: "Write Markdown and see it rendered as you type.",
		Help: []help{
			{"Supports:", "headings, bold, italic, strikethrough, links, images, lists, task lists, tables, quotes and code."},
			{"Safe:", "HTML in your text is shown as text, never run."},
			{"Copy HTML:", "take the rendered HTML for a page or an email."},
		}},
	{Slug: "diff", Name: "Diff Checker", Group: "Text", Href: "/diff", Icon: "M9 3v18M15 3v18M4 3h16v18H4z",
		Blurb: "Compare two texts or files and see every change, word by word."},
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

func toolHandler(w http.ResponseWriter, r *http.Request) {
	var t *tool
	if slug := r.PathValue("slug"); slug != "" {
		if t = toolBySlug(slug); t == nil {
			http.NotFound(w, r)
			return
		}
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

// sitemapXML lists the public pages, including every tool.
func sitemapXML() string {
	s := `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`
	for _, p := range []string{"/", "/diff", "/tools"} {
		s += "<url><loc>https://devshire.in" + p + "</loc></url>"
	}
	for _, t := range tools {
		if t.Href == "" {
			s += "<url><loc>https://devshire.in/tools/" + t.Slug + "</loc></url>"
		}
	}
	return s + "<url><loc>https://devshire.in/privacy</loc></url></urlset>"
}
