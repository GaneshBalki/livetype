package main

// Guide text shown under each tool (and in its FAQ structured data), so the
// page has real words for people and search engines, not just a widget.

type faq struct{ Q, A string }

type guide struct {
	About []string // short paragraphs
	Steps []string
	FAQ   []faq
}

func (t *tool) Guide() *guide { return guides[t.Slug] }

// Related returns up to three other tools from the same group.
func (t *tool) Related() []*tool {
	var out []*tool
	for _, x := range tools {
		if x != t && x.Group == t.Group && len(out) < 3 {
			out = append(out, x)
		}
	}
	return out
}

// LD is the page's JSON-LD: the tool as a web application, plus its FAQ.
// html/template JSON-encodes it safely inside <script type="application/ld+json">.
func (t *tool) LD() []any {
	app := map[string]any{
		"@context": "https://schema.org", "@type": "WebApplication",
		"name": t.Name, "url": "https://devshire.in" + t.URL(),
		"applicationCategory": "DeveloperApplication", "operatingSystem": "Any",
		"browserRequirements": "Requires JavaScript",
		"offers":              map[string]any{"@type": "Offer", "price": "0", "priceCurrency": "USD"},
	}
	g := t.Guide()
	if g == nil || len(g.FAQ) == 0 {
		return []any{app}
	}
	qs := make([]any, len(g.FAQ))
	for i, f := range g.FAQ {
		qs[i] = map[string]any{"@type": "Question", "name": f.Q,
			"acceptedAnswer": map[string]any{"@type": "Answer", "text": f.A}}
	}
	return []any{app, map[string]any{"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": qs}}
}

const private = "No. Everything runs in your browser on your own device. Nothing you type or paste is sent to our server, logged or saved. The page is served with a security policy that blocks every network request, so it couldn't send your data even by mistake. You can check this in your browser's developer tools."

// privateLive is for tools with a Share live button: that one click is the only way text leaves the device.
const privateLive = "No. Everything runs in your browser on your own device, and nothing is logged or saved. Text leaves your device only if you click Share live, which asks first, hides any keys, tokens or passwords it finds, and then sends it to a live session for the people you give the link to."

var guides = map[string]*guide{
	"json": {
		About: []string{
			"Paste JSON from an API response, a log line or a config file, or open or drop a file, and get it back neatly indented, squeezed onto one line, or as one escaped string ready to put inside other JSON. If it's broken you see the line, the column and the exact spot, and Go to error puts your cursor there.",
			"Repair fixes the near-JSON people actually paste: comments and trailing commas from settings files, single quotes and bare keys from JavaScript, True and None from Python, code fences from chat answers, JSON Lines from logs, and text cut off part way. It never changes anything silently: you get a list of every fix, and Undo repair puts your text back.",
			"Tree view opens and closes each part with the mouse or the arrow keys. Pick any value to copy its path, like .order.items[0].sku, or type a path in the filter box to see only that part. Very long numbers such as 64-bit IDs stay exact, and files over 1 MB are handled off the page so typing stays smooth.",
		},
		Steps: []string{
			"Paste your JSON, open or drop a file, or click Example.",
			"If it's invalid, click Repair to fix it, or Go to error to fix it yourself.",
			"Pick Format, Minify or String, and turn on Sort keys if you want a stable order.",
			"Switch to Tree to browse it, or type a path like .items[*].id in the filter box.",
			"Copy the result, or click Share live to walk someone through it.",
		},
		FAQ: []faq{
			{"How do I find the error in invalid JSON?", "The formatter shows the line and column where parsing stopped, with the line itself and a ^ under the spot. Click Go to error to jump there. Common causes are a trailing comma, single quotes, a missing comma or an unclosed bracket."},
			{"Can it fix broken JSON?", "Yes. Repair fixes comments, trailing and missing commas, single and curly quotes, keys without quotes, Python True, False and None, NaN, code fences, JSON Lines and text that was cut off. It lists every change it made, so nothing is hidden, and Undo repair brings back your original. If it can't be sure, it says so instead of guessing."},
			{"How do I get the path to a value?", "Switch to Tree, click the value (or move to it with the arrow keys) and click Copy path. Paths look like .order.items[0].sku, the same as in jq. Type one in the filter box to see only that part; [*] picks every item, as in .items[*].sku."},
			{"What is the difference between formatting and minifying JSON?", "Formatting adds line breaks and indentation so people can read it. Minifying removes all extra spaces so the JSON is as small as possible for sending over a network. String gives the minified JSON as one escaped string, for when JSON has to go inside other JSON or a code literal. The data is the same in all three."},
			{"Can it open large JSON files?", "Yes. Open or drop a file up to 50 MB. Above 1 MB the work moves off the page so it doesn't freeze, colours are turned off to keep it quick, and the tree loads 500 items at a time."},
			{"Is my JSON uploaded anywhere?", privateLive},
			{"Does sorting keys change my data?", "No. JSON objects have no meaningful key order, so sorting only changes how the text looks. Arrays keep their order."},
		},
	},
	"json-compare": {
		About: []string{
			"Paste two versions of a JSON document, such as an API response before and after a change or two config files, and get a list of every value that was added, removed or changed. Each one shows its path, like .order.items[0].qty, with the old and new value.",
			"It compares the data, not the text. Key order, spacing, indentation and number formats like 1 and 1.0 don't count as changes, so you only see what really differs.",
			"See both files side by side with the changed lines marked, or as a list you can click to jump to each change. Lists of records are matched by their id, fields like timestamps can be ignored, and the whole change can be copied as a JSON Patch.",
		},
		Steps: []string{
			"Paste the original JSON on the left and the changed JSON on the right, open two files, or click Example.",
			"Read the changes side by side, or switch to List to see each path with its old and new value.",
			"Add fields to Ignore, such as updatedAt, if they change every time and don't matter.",
			"Copy one path, the whole list, or Copy as JSON Patch to apply the change in code.",
		},
		FAQ: []faq{
			{"Does key order matter when comparing JSON?", "No. JSON objects have no order, so {\"a\":1,\"b\":2} and {\"b\":2,\"a\":1} count as the same. Only values that really differ are listed."},
			{"How are arrays compared?", "If every item in a list has an id field (id, _id, uuid, key, slug, sku, code or name), items are matched by that id, so inserting one item shows as one added item, not every item after it changing. Otherwise items are compared by position. Turn on Ignore list order to treat lists like [1,2] and [2,1] as equal. To compare the text line by line instead, use the Diff Checker."},
			{"How do I ignore fields like timestamps?", "Type them in Ignore, separated by commas. A plain name like updatedAt is skipped wherever it appears. A path like .meta.requestId or .users[*].lastSeen skips only that place."},
			{"What is Copy as JSON Patch?", "A JSON Patch (RFC 6902) is a standard list of add, remove and replace steps. Applying it to the original gives the changed file. Libraries for it exist in most languages, so you can store or send just the change."},
			{"What does a path like .items[0].qty mean?", "It points to one value: the qty key, inside the first item (counting from 0) of the items list. The same path works in jq."},
			{"Is my JSON uploaded anywhere?", private},
		},
	},
	"json-csv": {
		About: []string{
			"Turn a JSON array of objects into a CSV file you can open in Excel or Google Sheets, or turn a CSV export back into JSON for code. Each object becomes a row and each key a column; nested objects become dotted columns like team.name.",
			"Values with commas, quotes or line breaks are quoted the standard way (RFC 4180), so the file opens cleanly. Paste an API reply like {\"data\": [...]} and the list inside is found for you. JSON Lines (one object per line, as in many log files) works too.",
		},
		Steps: []string{
			"Choose JSON → CSV or CSV → JSON.",
			"Paste your data on the left, open a file, or click Example.",
			"Pick a separator if you need semicolons or tabs, and how lists inside records should be written.",
			"Check the result as text or as a table, then Copy or Download a .csv or .json file.",
		},
		FAQ: []faq{
			{"How are nested objects and arrays converted to CSV?", "Nested objects are flattened into dotted column names, so {\"user\":{\"name\":\"Asha\"}} gives a user.name column. For lists you choose: keep them as JSON text in one cell (nothing is lost), join plain values with a semicolon, give each item its own column (tags.0, tags.1), or give each item its own row with the other fields repeated."},
			{"Can CSV be turned back into nested JSON?", "Yes. With Nest dotted columns on, a column named user.name becomes {\"user\":{\"name\":...}}, and columns like tags.0 and tags.1 become a list again."},
			{"Will the CSV open correctly in Excel?", "Yes. The download includes a marker that tells Excel the file is UTF-8, so accents and emoji display correctly. If your Excel expects semicolons, pick Semicolon as the separator."},
			{"What does Safe for Excel do?", "Text that starts with =, +, - or @ can run as a formula when a spreadsheet opens the file, which attackers use to hide links or commands in exported data. Safe for Excel puts an apostrophe in front of such text so it shows as plain text. Real numbers are never changed. Turn it off if the CSV is going to a program, not a spreadsheet."},
			{"Are numbers kept as numbers when converting CSV to JSON?", "Yes, with Detect types on: numbers, true/false and cells holding JSON become real JSON values. Values like 007 and very long IDs stay as text so they don't change."},
			{"Is my data uploaded anywhere?", private},
		},
	},
	"curl": {
		About: []string{
			"Paste a curl command and get the same HTTP request as code in 11 languages: JavaScript fetch, Node.js axios, Python requests, Python httpx, Go net/http, PHP curl, Java HttpClient, C# HttpClient, Rust reqwest, PowerShell, or a clean multi-line curl. Headers, JSON and form bodies, file uploads, basic auth, cookies, redirects, timeouts, compression and -k are all carried over.",
			"It reads more than curl. Paste a fetch(…) call or a PowerShell Invoke-WebRequest, the other two formats Chrome's Copy menu gives you, and it is turned into any of the same languages. A fetch call is read as data and never run.",
			"Each library has its own defaults, and the code follows them honestly. Python requests and Go follow redirects on their own; httpx, PHP and Java only do with -L, so the code switches that on when you ask. When a library has no match for an option, like a connect timeout in PowerShell, a short comment in the code says so instead of dropping it silently.",
			"Copied commands are full of live tokens and session cookies. Turn on Hide secrets and every Authorization value, cookie, password, API key and secret-named field is replaced with [hidden], keeping the scheme, so you can paste the code into a chat, ticket or repo. The list of what was hidden is shown under the code.",
		},
		Steps: []string{
			"Paste a curl command, a fetch call or a PowerShell request, or click Example.",
			"Pick a language. Turn on Hide secrets if the code is going anywhere public.",
			"Copy the code. Notes, like a body read from a file or an option the language lacks, are shown above it.",
		},
		FAQ: []faq{
			{"Which curl options are supported?", "The ones that shape a request: -X, -H, -d, --data-raw, --data-binary, --data-urlencode, --json, -F, -u, -b, -A, -e, -G, -I, -L, -m, --connect-timeout, --compressed and -k. Options that only change curl's own output, like -s or -o, are skipped."},
			{"Can I paste a fetch call or PowerShell instead of curl?", "Yes. In Chrome DevTools, Copy as fetch and Copy as PowerShell both work, including the session, cookie and header lines PowerShell copies. The tool reads the URL, method, headers and body and writes them in the language you pick."},
			{"Why does curl -d send a POST?", "curl switches to POST whenever there is a body, and sends it as application/x-www-form-urlencoded unless you set a Content-Type. The generated code does the same. Add -G to send the data in the URL as a GET instead."},
			{"Why did my -u user name and password disappear?", "When the command also has an Authorization header, curl sends that header and ignores -u. The code does the same, so you don't end up with two Authorization headers."},
			{"What does Hide secrets hide?", "Authorization and Proxy-Authorization values (the Bearer or Basic word stays), every cookie value, the -u password, headers, URL and form fields and JSON keys whose names look secret, like token, api_key, password or session, and token shapes such as JWTs and cloud keys anywhere else. Check the result before you share it: a secret under an ordinary name can still slip through."},
			{"Why are some headers missing in the browser?", "Browsers don't let fetch set Cookie, User-Agent, Referer or Host. The fetch code keeps them, with a note, because they still work in Node.js 18 and later."},
			{"Is my command uploaded?", private},
		},
	},
	"sql": {
		About: []string{
			"Paste a long one-line query and get it back laid out one clause per line: SELECT, FROM, JOIN, WHERE, GROUP BY and ORDER BY each start a line, conditions break at AND and OR, and subqueries are indented. CASE expressions get one WHEN per line with END lined up under CASE, and CREATE TABLE lists one column or constraint per line.",
			"Pick your database so its own syntax is read correctly: [bracket names], #temp tables and GO batches in SQL Server, # comments and backslash escapes in MySQL and BigQuery, $$ function bodies in PostgreSQL and Snowflake, and colon paths like v:a.b in Snowflake. Stored procedures with BEGIN … END, MySQL DELIMITER blocks and $$ bodies are kept exactly as you typed them, so the formatter never breaks code it can't fully read.",
			"Formatting only changes spaces, line breaks and keyword case. Every name, string, number and comment is kept as typed, and this is checked on every release. If something is wrong in the query, like a string that is never closed, a stray ) or a CASE without END, the line and column are shown under the result.",
			"Choose upper-case, lower-case or as-typed keywords and 2 spaces, 4 spaces or tabs, strip comments before you paste a query into a ticket, or Minify a formatted query back to one line. Optimizer hints like /*+ … */ are kept even when comments are stripped.",
		},
		Steps: []string{
			"Paste your SQL, or click Example.",
			"Pick your database, then keyword case and indent, or switch to Minify.",
			"Fix anything listed under the result, then copy it, or click Share live to walk someone through the query.",
		},
		FAQ: []faq{
			{"Which SQL dialects does it handle?", "Standard SQL, PostgreSQL, MySQL and MariaDB, SQLite, SQL Server (T-SQL), BigQuery and Snowflake. The dialect decides how comments, quotes and blocks are read, such as [names] and GO in SQL Server or $$ bodies in PostgreSQL. Dialect extras like :: casts, $1 and :name parameters, @variables, QUALIFY and CROSS APPLY pass through and are laid out."},
			{"Does it change what my query does?", "No. Only spaces, line breaks and keyword case change. Strings, numbers, names and comments stay exactly as typed, and stored procedures are left untouched. Each release is tested to make sure formatting never adds, drops or reorders anything in every dialect."},
			{"Does it check that my SQL is valid?", "Partly. It points out what most often breaks a pasted query: a string, quoted name or comment that is never closed, a ( without its ), a stray ), and CASE without END, with the line and column. It does not run the query or check table and column names."},
			{"Why is my stored procedure not formatted?", "Procedures, functions and triggers with a BEGIN … END body, MySQL DELIMITER blocks and $$ bodies are kept as typed. Their inner statements follow rules a formatter can easily get wrong, and a broken procedure costs more than an untidy one."},
			{"Is my query uploaded?", privateLive},
		},
	},

	"cron": {
		About: []string{
			"Paste a cron schedule and read it in plain English, then check when it will run next. It reads the four formats people actually paste: Unix cron (crontab, GitHub Actions, Kubernetes), Quartz, Spring @Scheduled and AWS EventBridge. It picks the format from the shape of the schedule and says which one it used, so 0 0 12 ? * MON-FRI is not mistaken for a five-field crontab line.",
			"Next runs are worked out in the time zone the job really runs in, and any run that lands on a daylight-saving change is flagged, with what that scheduler does about it. The same schedule is also written out in the other formats, with the weekday numbers fixed: 1-5 in Unix cron is 2-6 in Quartz and AWS.",
			"It understands ranges, steps, lists, month and weekday names, @daily-style shortcuts, and the Quartz and AWS extras: L (last), W (nearest weekday), # (the nth weekday) and ?. You can paste a whole crontab line, command included.",
		},
		Steps: []string{
			"Type or paste a cron schedule, or pick a common one from the list.",
			"Check the format it was read as, or pick yours from Format.",
			"Set Runs in to the time zone your server or scheduler uses (UTC for most servers).",
			"Read the next runs, and copy the schedule in another format if you are moving the job.",
		},
		FAQ: []faq{
			{"What are the five fields in a cron expression?", "In order: minute (0–59), hour (0–23), day of the month (1–31), month (1–12 or JAN–DEC) and day of the week (0–7, where 0 and 7 are Sunday, or SUN–SAT). Quartz and Spring add seconds at the front; Quartz and AWS can add a year at the end."},
			{"What does */15 mean in cron?", "Every 15th value of that field. In the minute field, */15 runs at minutes 0, 15, 30 and 45 of every hour."},
			{"What if both day of month and day of week are set?", "Unix cron runs when either one matches: 0 9 1 * MON runs on the 1st of every month and also every Monday. Spring runs only on days that match both. Quartz and AWS do not allow both: one of the two must be ?."},
			{"Why does Quartz say 2-6 for Monday to Friday?", "Quartz and AWS EventBridge count Sunday as 1 and Saturday as 7. Unix cron and Spring count Sunday as 0. Copying 1-5 from a crontab into Quartz would run Sunday to Thursday, which is why the tool rewrites the numbers when it converts."},
			{"What do L, W and # mean?", "They are Quartz and AWS extras. L in day of month is the last day; 6L in day of week is the last Friday (Quartz numbering). 15W is the weekday nearest the 15th. 6#3 is the third Friday. Unix cron has none of these."},
			{"What happens to a cron job when the clocks change?", "A run at a time that is skipped (clocks go forward) or repeated (clocks go back) is flagged in the list. Linux cron runs a skipped job right after the jump and a repeated one once. EventBridge Scheduler skips it and runs a repeated one once. Running jobs in UTC avoids the problem."},
			{"How often can GitHub Actions run a schedule?", "At most every 5 minutes, always in UTC, and a run can start late when GitHub is busy. The tool warns you when a schedule asks for more."},
			{"Is my schedule uploaded?", "No. Everything is worked out in your browser."},
		},
	},
	"timestamp": {
		About: []string{
			"A Unix timestamp counts the time since 1 January 1970 in UTC. Paste one and see it as a normal date in UTC and in any time zone, in ISO 8601, RFC 2822 and HTTP form, with its ISO week, day of the year and how long ago or how far ahead it is.",
			"It reads more than plain numbers: seconds, milliseconds, microseconds and nanoseconds by their length, .NET ticks, Windows FILETIME (LDAP) and Excel serial dates when you pick them, and the time inside a MongoDB ObjectId, a ULID or a UUID v1 or v7.",
			"Type a date like 2026-11-27 14:30 and it is read in the time zone you choose, so you can turn a meeting time in another city into a timestamp. Annotate a log takes a whole log, JSON or CSV and writes the readable time after every timestamp in it.",
		},
		Steps: []string{
			"Paste a timestamp, a date, or an ID that carries a time. The unit is detected; pick it yourself for ticks, FILETIME or Excel.",
			"Set Time zone to the one the date was written in, and add cities under Same moment in.",
			"Copy any value with its Copy button, or click Use now for the current time.",
			"For a log, switch to Annotate a log and paste it: each time gets the readable time added after it.",
		},
		FAQ: []faq{
			{"How do I know if a timestamp is in seconds or milliseconds?", "Count the digits. Timestamps for today's dates have 10 digits in seconds, 13 in milliseconds, 16 in microseconds and 19 in nanoseconds. The converter detects this for you. If it guesses wrong, pick the unit yourself."},
			{"Which time zone does a Unix timestamp use?", "None. A Unix timestamp is the same moment everywhere. Only the way it is shown as a date depends on the time zone, which is why you can list it in several."},
			{"What time zone is a date without one read in?", "The one set in Time zone, which starts as yours. A date with Z or an offset, like 2026-11-27T14:30:00+05:30, is read as written. The converter always says which zone it used, and warns when that clock time is skipped or happens twice because of daylight saving."},
			{"Can it read the time from a MongoDB ObjectId or a ULID?", "Yes. Paste the ID and it reads the time it was made: the first 8 hex digits of an ObjectId are seconds, the first 10 letters of a ULID are milliseconds, and UUID v1 and v7 carry a time too."},
			{"What are .NET ticks, FILETIME and Excel dates?", ".NET ticks count 100-nanosecond steps from the year 1. Windows FILETIME, also used by Active Directory and LDAP, counts them from 1601. Excel counts days from 30 December 1899 on the local clock, with the time as a fraction. Pick the unit, then paste the number."},
			{"Which times does Annotate a log find?", "Unix times of 10, 13, 16 or 19 digits that fall between the years 2000 and 2100, and ISO 8601 times that carry Z or an offset. Times without a zone are left alone, because nobody can tell which zone they meant."},
			{"Is my data uploaded?", "No. Everything is worked out in your browser."},
		},
	},
	"color": {
		About: []string{
			"Convert any CSS color into every format CSS understands: HEX, RGB, HSL and HWB, and the newer OKLCH, OKLab, LAB, LCH and color(display-p3 …). Type or paste it in any of these forms, use a name such as teal, pick it with the picker, or in Chrome and Edge pick any pixel on your screen. What you typed stays as you typed it; every other format is worked out from it.",
			"Newer screens show more colors than HEX can hold. The tool says whether your color fits in sRGB (every screen), Display P3 (recent phones and Macs) or Rec. 2020. When it does not fit in sRGB, HEX, RGB, HSL and HWB give the nearest sRGB color, found the way the CSS Color 4 spec says browsers should: lowering the chroma until the change is no longer visible, rather than cutting each channel.",
			"Check contrast against any second color, not only white and black. Swap turns text into background and back, and see-through colors are blended first, as the browser draws them. The result is graded for body text, large text, and icons and borders, using the WCAG ratios.",
			"Shades gives an 11-step scale from 50 to 950 with your color's hue, spaced evenly by OKLCH lightness so the steps look evenly spaced too. Your color keeps its own step. Copy the scale as CSS variables, in HEX or in OKLCH.",
		},
		Steps: []string{
			"Type or paste a color, click the swatch to pick one, or use Pick from screen.",
			"Copy the format you need. If a gamut note appears, use OKLCH or Display P3 for the exact color and HEX as the fallback.",
			"Type a second color under Contrast to check text on it, and copy the shade scale if you are building a palette.",
		},
		FAQ: []faq{
			{"What is OKLCH and why use it?", "OKLCH describes a color by lightness, chroma (how colorful) and hue, in a space built to match how people see. Changing only the lightness gives a lighter or darker version that keeps the same look, and two colors with the same lightness look equally light, which HSL does not manage. Every current browser supports it."},
			{"Why do HEX and OKLCH give different colors?", "Your color is outside sRGB, the range HEX can hold. OKLCH and Display P3 keep the exact color, which wide-gamut screens show; HEX, RGB, HSL and HWB give the nearest sRGB color, which is what other screens show. Use both, with the HEX first as the fallback."},
			{"What contrast ratio do I need?", "WCAG AA asks for at least 4.5:1 for body text and 3:1 for large text (24px, or 19px bold) and for icons, borders and other parts of the interface. AAA asks for 7:1 and 4.5:1. The tool grades each one."},
			{"What does the 8-digit HEX mean?", "The last two digits are the alpha, or opacity: ff is fully solid and 00 is fully transparent. #16794a80 is the same green at about 50% opacity. Modern formats write it after a slash: oklch(51% 0.115 157 / 0.5)."},
			{"Is my color sent anywhere?", private},
		},
	},
	"json-ts": {
		About: []string{
			"Paste a sample of JSON, such as an API response, and get TypeScript interfaces you can drop into your code. Every nested object gets its own interface, named after its key.",
			"When an array holds several objects, they are merged into one type: a field that is missing from some of them is marked optional with ?, and a field with different kinds of values becomes a union such as number | string.",
			"Switch to Zod to get a schema that also checks the data when your app runs, with the TypeScript type taken from it.",
		},
		Steps: []string{
			"Paste your JSON on the left, or open a file.",
			"Optionally set the root name, such as User or OrderResponse, and pick TypeScript or Zod.",
			"Copy the result on the right.",
		},
		FAQ: []faq{
			{"Why is a field typed as null?", "The sample only had null for that field, so the real type can't be known. Replace null with the type you expect, such as string | null."},
			{"How are arrays typed?", "All items in an array are combined. An array of numbers becomes number[], a mix becomes (number | string)[], and an array of objects becomes one interface with optional fields where items differ. An empty array becomes unknown[]."},
			{"Should I use interface or type?", "Either works for these shapes. Pick one under Declare as to match your team's style. You can also mark fields readonly, and add | undefined to optional fields if you use exactOptionalPropertyTypes."},
			{"Can I give it more than one sample?", "Yes. Paste several responses as JSON Lines, one per line. They are merged, so a field missing from some samples comes out optional."},
			{"What is the Zod output for?", "TypeScript types vanish when the code runs, so they can't catch a bad API reply. A Zod schema checks the data at run time, and z.infer gives you the same type for free. You need the zod package in your project."},
			{"Is my JSON uploaded?", private},
		},
	},
	"password": {
		About: []string{
			"Generate strong passwords right in your browser. They come from the Web Crypto secure random generator, the same kind used for encryption keys. Nothing is sent to our server, saved, or put in the page address, and the page has no Share button on purpose.",
			"Pick Random for a password a password manager will remember for you. Choose the length, the kinds of characters, the exact symbols a site allows, and any characters to leave out; each password still has at least one of every kind you tick.",
			"Pick Passphrase for something you have to type or remember, such as the master password of a password manager. It strings together words from the EFF large word list of 7,776 words, with your choice of separator, capitals and a number. Pick PIN for a phone or card code.",
			"The strength line counts bits of randomness from your settings: how many equally likely results the generator could have picked. It is not a guess at crack time, and it is only true for a password you use as it was made.",
		},
		Steps: []string{
			"Pick Random, Passphrase or PIN.",
			"Set the length, the number of words or digits, and the characters a site allows.",
			"Copy the result, or click Generate again for a new one. Set How many to make up to 50 at once.",
		},
		FAQ: []faq{
			{"How long should a password be?", "Current NIST guidance (SP 800-63B-4) asks for at least 15 characters when a password is the only thing protecting an account. Length adds more strength than symbols do. Here, 65 bits or more shows as strong and 100 or more as very strong; a 20-character random password is about 130 bits."},
			{"Is a passphrase as strong as a random password?", "It can be. Each word from a 7,776-word list adds about 12.9 bits, so six words give about 78 bits, which is strong, and they are much easier to type and remember. Add words for more strength; capitals and a number add little."},
			{"Is it safe to make a password on a website?", "Here, yes. The password is made by your own browser and never leaves your device: nothing is sent to our server, saved, or put in the address bar, and only your settings are kept for this tab. You can even disconnect from the internet after the page loads."},
			{"What if a site only allows some symbols?", "Type the symbols it allows in the Symbols box, and the generator uses only those. Use Leave out for characters a site rejects, such as quotes or a backslash. The strength line updates to match."},
			{"Why avoid look-alike characters?", "I, l and 1, or O and 0, are easy to confuse when you read a password aloud or type it from paper. Leaving them out costs only a little strength."},
			{"Where do the passphrase words come from?", "From the EFF large word list (eff.org/dice), shared under a Creative Commons Attribution licence. The list loads from this site the first time you pick Passphrase."},
		},
	},
	"timezone": {
		About: []string{
			"Convert a date and time from one time zone to many cities at once. Search for any of the 400+ time zones by city, by country, or by a short name such as PST, EST or IST. Daylight saving time is worked out for the exact date you pick, so a call in March or November shows the right hour in every city.",
			"The meeting planner lays out the whole day for each city, hour by hour. Working hours (9:00 to 18:00) are green, and the bottom row shows the hours when everyone is at work, so you can pick a call time that suits the whole team.",
			"When you have a time, copy a link to it or add it to Google Calendar, Outlook or any calendar app with an .ics file. Whoever opens the link sees the same moment, with their own city added. If a city changes its clocks in the weeks after your date, the tool warns you and shows how the gap changes.",
		},
		Steps: []string{
			"Pick the date and time, and the city or time zone it is in.",
			"Add the cities you want to compare. Remove any you don't need.",
			"Read the time in each city, or click an hour in the planner to try another time. Copy one time or all of them.",
		},
		FAQ: []faq{
			{"What time is it in another city?", "Click Now, then add the city. The list shows the current time there, its UTC offset and how many hours it is ahead of or behind you."},
			{"Does it handle daylight saving time?", "Yes. Offsets come from your browser's time zone database for the exact date you pick. If a time does not exist because the clocks go forward, or happens twice because they go back, the tool says so."},
			{"How do I find a meeting time for teams in different countries?", "Add every team's city. The meeting planner shows each city's working hours in green, and the Everyone row marks the hours when all of them are at work."},
			{"How do I share a meeting time?", "Click Copy link. The link holds the date, time and cities, and opens in the reader's own time zone, so nobody has to do the sums. Add to calendar does the same for Google Calendar, Outlook or an .ics file."},
			{"Which time zone is CST or IST?", "Some short names mean more than one zone. IST is India, Ireland or Israel; CST is US Central, China or Cuba. Type the short name and the list shows every meaning, so you can pick the right one."},
			{"Why does India show half an hour?", "India is 5 hours 30 minutes ahead of UTC, and a few places, such as Nepal, are 45 minutes off the hour. The tool shows these offsets exactly."},
			{"Is my data sent anywhere?", private},
		},
	},
	"number-base": {
		About: []string{
			"Convert whole numbers between binary, octal, decimal and hexadecimal, or any base from 2 to 36. Numbers of any size convert exactly, far beyond the 64-bit limit of most calculators.",
			"Type 0x, 0b or 0o in front of a number to give its base. Spaces, commas and underscores are ignored, so you can paste 1,000,000 or 0b1010_1010 as they are.",
			"Pick a width, from 8 to 128 bits, to see the number the way a computer stores it: the signed (two's complement) and unsigned value, the hex, and the bytes in big-endian and little-endian order. Every bit is a button; click one to flip it and watch all the values change.",
			"Floating point mode shows how a 16, 32 or 64-bit float (IEEE 754) stores a number: the sign, exponent and fraction bits, the exact value that is really stored, and the rounding error. Paste a bit pattern such as 0x3fb999999999999a to read it back.",
		},
		Steps: []string{
			"Choose the base of your number (decimal by default).",
			"Type or paste the number, and copy the result you need.",
			"Pick a width to see two's complement, bytes and the bit grid, or switch to Floating point for IEEE 754.",
		},
		FAQ: []faq{
			{"How do I convert hex to decimal?", "Choose Hex (16) and type the number, or type it with 0x in front, such as 0x1F4. The decimal row shows 500."},
			{"How many bits does a number need?", "The binary row shows the bit count. For example, 255 needs 8 bits and 256 needs 9."},
			{"How do negative numbers work in binary?", "Computers store them in two's complement. Pick a width, such as 16 bits, and type -200: the tool shows 0xff38 and the bits. With Any size, a minus sign is kept instead, so -255 is -ff in hex."},
			{"What does 0xff mean as a signed number?", "Pick 8 bits and type 0xff. Unsigned it is 255; signed (two's complement) it is -1. If a value needs more bits than the width you picked, the tool says so and shows how it wraps."},
			{"What is the difference between big-endian and little-endian?", "It is the order the bytes are stored in. Big-endian puts the most significant byte first (network order); little-endian, used by x86 and most ARM systems, puts it last. The tool shows both."},
			{"Why is 0.1 + 0.2 not 0.3?", "0.1 cannot be stored exactly in binary. Floating point mode shows that a 64-bit float really stores 0.1000000000000000055511151231257827…, and the rounding error. Those tiny errors add up."},
			{"Is my input sent anywhere?", private},
		},
	},
	"byte-size": {
		About: []string{
			"Convert a size between bytes, kilobytes, megabytes, gigabytes and terabytes, and their binary twins kibibytes, mebibytes and gibibytes. Type a number with or without a unit, such as 1.5 GB, 512 MiB or 1048576.",
			"Two systems are in use. Disk makers, networks and macOS count in 1000s, so 1 GB is 1,000,000,000 bytes. Memory and Windows count in 1024s, so Windows shows 1 GiB (1,073,741,824 bytes) and calls it GB. That is why a new 1 TB drive shows as about 931 GB on a Windows PC.",
			"Network speeds are in bits, not bytes. Type 100 Mbit or 100 Mbps to see that it moves 12.5 MB each second.",
		},
		Steps: []string{
			"Type a size, such as 1.5 GB or 100 Mbit.",
			"Read it in decimal and binary units side by side, and copy the one you need.",
			"Tick the box if your number came from Windows, where MB and GB count in 1024s.",
		},
		FAQ: []faq{
			{"Is 1 KB 1000 or 1024 bytes?", "By the standard, 1 kB is 1000 bytes and 1 KiB is 1024 bytes. Many programs, and Windows, still write KB for 1024 bytes. This tool shows both."},
			{"Why does my 1 TB drive show 931 GB?", "The drive maker counts 1 TB as 1,000,000,000,000 bytes. Windows divides by 1024 three times and shows about 931, but still writes GB. Nothing is missing."},
			{"What is the difference between Mb and MB?", "Mb (or Mbit) is megabits and MB is megabytes. There are 8 bits in a byte, so a 100 Mbps connection moves at most 12.5 MB each second."},
			{"Is my input sent anywhere?", private},
		},
	},
	"uuid": {
		About: []string{
			"Generate random version 4 UUIDs, version 7 UUIDs that start with the current time so they sort in creation order, name-based version 5 UUIDs, or ULIDs. Make one or up to a thousand at once, in upper case, without hyphens, in braces or as a URN, one per line, comma separated or as a JSON array, and download them as a file.",
			"Paste any UUID or ULID to inspect it: its version and variant, when it was made, and for v1 and v6 the clock sequence and the node, which can be the network card (MAC) address of the machine that made it. A colored strip shows which part of the ID is time, version, variant or random.",
		},
		Steps: []string{
			"Choose v4, v7, v5 or ULID.",
			"Set how many you need and the format, or for v5, the namespace and the names.",
			"Copy or download the list, or click Generate again for new ones.",
		},
		FAQ: []faq{
			{"Should I use UUID v4 or v7?", "Use v4 when you only need a unique ID. Use v7 for database keys: because it starts with the time, new rows are added in order, which keeps indexes smaller and faster. UUIDs made in the same millisecond still come out in order, using the counter from RFC 9562. Note that anyone who sees a v7 UUID can read when it was made."},
			{"What is a v5 UUID?", "A UUID made from a name and a namespace with SHA-1. The same name always gives the same UUID, so two systems can agree on an ID without talking. Use the DNS namespace for domain names, URL for web addresses, or paste your own namespace UUID."},
			{"What is a ULID?", "A 26-character ID that also starts with the time, written in Crockford base 32 so it is shorter and has no look-alike letters. A ULID and a UUID are both 128 bits, so the inspector converts one into the other."},
			{"Can two generated UUIDs be the same?", "In practice, no. They come from your browser's secure random generator, and a v4 UUID has 122 random bits, so a repeat is astronomically unlikely."},
			{"Can I get the creation time from a UUID?", "Only from time-based versions such as v1, v6 and v7, or a ULID. Paste one into Inspect to see its date. A v4 or v5 UUID holds no time."},
			{"Can a UUID leak my MAC address?", "A v1 or v6 UUID can carry the network card address of the machine that made it. Inspect shows the node and says whether it looks like a real address or a random one. Use v4 or v7 when that should stay private."},
			{"What is the UUID variant?", "The first digit of the fourth group says which standard the UUID follows. 8, 9, a or b means the normal RFC 9562 layout, so the version digit is meaningful. Anything else is an old or non-standard ID, and Inspect says so."},
			{"Is my data sent anywhere?", private},
		},
	},
	"base64": {
		About: []string{
			"Base64 turns any text or data into plain letters, digits and a few symbols, so it can travel safely in URLs, JSON, emails and HTTP headers. This tool encodes and decodes it with full UTF-8 support, so emoji and every language work.",
			"Open or drop a file or image to get its Base64 or a data URI, with a preview. Decode Base64 or a data URI that isn't text and you get the file back: it names the type (PNG, PDF, ZIP and more), shows the first bytes as hex and lets you download it.",
			"URL-safe mode uses - and _ instead of + and / and drops the = padding, the form used inside JWTs. The decoder accepts both, with or without padding and line breaks, and says what it fixed.",
		},
		Steps: []string{
			"Choose Encode or Decode.",
			"Paste your text, or open or drop a file. The result updates as you type.",
			"Turn on URL-safe if the value goes in a URL or token, or Data URI to use it in HTML or CSS.",
			"Copy the result, download a decoded file, or click Swap to reverse it.",
		},
		FAQ: []faq{
			{"Is Base64 encryption?", "No. Base64 only changes how data is written; anyone can decode it. Never use it to hide passwords or secrets."},
			{"How do I turn an image into a data URI?", "Choose Encode, open or drop the image and turn on Data URI. Copy the result into an img src or a CSS url(). It is about a third larger than the file, so it suits small icons best."},
			{"Why does my Base64 end with = or ==?", "Base64 works in groups of three bytes. When the data doesn't fill the last group, = signs pad it out. URL-safe Base64 usually leaves them off, and this decoder accepts both."},
			{"What if the decoded data isn't text?", "You get the file back: the tool names the type when it knows it, shows the first bytes as hex, previews images, and Download saves the whole file. Nothing is uploaded."},
		},
	},
	"url": {
		About: []string{
			"URLs can only carry certain characters, so spaces, &, ? and non-English letters are written as percent codes like %20. Encode a value before putting it in a link, or decode a messy URL to read it.",
			"Pick the encoding style you need: One value escapes everything special, Whole URL keeps the characters that give a URL its shape, Form writes spaces as + the way HTML forms do, and Strict RFC 3986 also escapes ! ' ( ) * for signed requests and strict servers.",
			"Paste a full URL to see it split into host, path and every query parameter. The parameters are an editable table: change, add or remove one and copy the URL rebuilt from it.",
			"The tool spots text that was encoded twice (%2520 instead of %20) and decodes one more layer when you ask. It also shows international hosts both as people read them and in the punycode form browsers send, and warns when a host uses letters that only look Latin.",
		},
		Steps: []string{
			"Choose Encode or Decode, and an encoding style if you are encoding.",
			"Paste the text or URL. Turn on + means space when decoding form data.",
			"Read the URL parts and edit the query parameters, then copy what you need.",
		},
		FAQ: []faq{
			{"What is the difference between encoding a component and a full URL?", "A full URL keeps characters like : / ? & = because they give the URL its structure. A single component, such as one parameter value, must escape them too, or they would break the URL."},
			{"Why do spaces sometimes become + and sometimes %20?", "HTML forms send spaces as +, while URLs in general use %20. Both mean a space in a query string. Pick the Form style to encode with +, and turn on + means space to decode it."},
			{"What is double encoding?", "Encoding text that is already encoded, so each % becomes %25 and a space ends up as %2520. Servers then see %20 instead of a space. When a decoded result still has percent codes, the tool says how many layers there are and offers Decode again."},
			{"What is punycode, and what is a look-alike domain?", "Domain names with non-English letters travel as punycode, starting with xn--. Some letters in other alphabets look exactly like Latin ones, so a host can read like a well-known site and still be a different one. The tool shows both forms and warns about mixed or look-alike letters."},
			{"Is my URL sent to a server?", private},
		},
	},

	"jwt": {
		About: []string{
			"A JSON Web Token has three parts separated by dots: a header, a payload of claims and a signature. Paste a token to read the header and payload as formatted JSON. Every claim is listed with what it means, and exp, iat and nbf are shown as real dates with a clear note if the token has expired.",
			"To check the signature, paste the shared secret (HS256, HS384, HS512) or the public key (RS, PS, ES and EdDSA) as PEM, a certificate, a JWK or the issuer's whole key set (JWKS). The right key is picked by its kid. The check uses your browser's built-in Web Crypto; the page never fetches keys and can't make network requests.",
			"It also warns about what a careful server would refuse: alg none, a missing or very long expiry, times in milliseconds, a token that isn't valid yet, and a header that names its own key. Encrypted tokens (JWE) are recognised and explained.",
		},
		Steps: []string{
			"Paste the token, with or without the word Bearer.",
			"Read the header, the payload and what each claim means, and check any warnings.",
			"To check the signature, paste the secret or public key under Verify signature.",
			"To make a token, switch to Create, edit the payload, type a secret and copy the signed token.",
		},
		FAQ: []faq{
			{"Can it verify the JWT signature?", "Yes, on your device. Paste the shared secret for HS tokens, or the public key for RS, PS, ES and EdDSA tokens as PEM, a certificate, a JWK or a JWKS. The key is never saved and this page is not allowed to make network requests. Use a test secret when you can: a real secret belongs on your server."},
			{"Why won't it take my private key?", "Checking a signature needs only the public key. A private key lets anyone sign tokens as you, so it should never be pasted into any website, and this page refuses it."},
			{"What is a key confusion attack?", "A token that says HS256 is checked with a shared secret. If a server checks it with its RSA public key as the secret, anyone can sign a token with that public key, because it is public. The tool warns when an HS token is checked with a public key."},
			{"Is it safe to paste a real token here?", "Decoding happens only on your device and the token is never sent anywhere: this page is not allowed to make network requests, and it forgets the token when you reload. Still, treat live tokens like passwords and prefer expired or test ones."},
			{"Can I create a JWT here?", "Yes. Switch to Create, edit the payload, pick HS256, HS384 or HS512 and type a secret. The token is signed on your device and the secret is never saved. Use a test secret: a real one belongs only on your server."},
			{"Can anyone read a JWT?", "Yes. The header and payload are only Base64URL encoded, not encrypted. Never put passwords or secrets in a JWT payload. An encrypted token (JWE) has five parts instead of three, and only its header can be read."},
			{"What do exp, iat and nbf mean?", "exp is when the token expires, iat is when it was issued and nbf is the time before which it must not be accepted. All are Unix timestamps in seconds, not milliseconds."},
		},
	},
	"ssh-key": {
		About: []string{
			"Make a new Ed25519 SSH key pair: the public key to put on a server or GitHub, the private key file to keep, and the SHA256 fingerprint that ssh and GitHub show for it. Ed25519 keys are short, fast and the type GitHub recommends.",
			"The keys are made by your browser's built-in Web Crypto on your own device. They are never saved, sent or put in the address bar, and the page's security policy blocks every network request. Close the tab and they are gone.",
			"The private key is written in the same OpenSSH format as ssh-keygen -t ed25519, without a passphrase. Add one after you save it with ssh-keygen -p, so the file is useless to anyone who copies it.",
		},
		Steps: []string{
			"Type a comment, such as you@laptop, so you can tell your keys apart (optional).",
			"Download the private key as ~/.ssh/id_ed25519 and the public key as id_ed25519.pub.",
			"Add the public key to GitHub or a server, and give the private key a passphrase with ssh-keygen -p.",
		},
		FAQ: []faq{
			{"Is it safe to make an SSH key in a browser?", "Here the key is made by the same Web Crypto that protects your banking sites, on your device, and it is never sent anywhere. If you would rather not trust any web page, run ssh-keygen -t ed25519 in a terminal: the result is the same kind of key."},
			{"How do I add the key to GitHub?", "Copy the public key, then in GitHub open Settings, SSH and GPG keys, New SSH key, and paste it. Never paste the private key anywhere."},
			{"Why do I get \"permissions are too open\"?", "ssh refuses a private key that others can read. Run chmod 600 ~/.ssh/id_ed25519."},
			{"Does it make RSA keys?", "Not yet. Ed25519 works with GitHub, GitLab and any OpenSSH from 2014 on. Very old servers may still need RSA: use ssh-keygen -t rsa -b 4096 for those."},
			{"Are my keys sent anywhere?", private},
		},
	},
	"certificate": {
		About: []string{
			"Paste an SSL/TLS certificate in PEM format, the text that starts with -----BEGIN CERTIFICATE-----, to see who it is for, who issued it, when it expires and which domain names (SANs) it covers. Paste a whole chain and each certificate is shown in order.",
			"It also shows the key type and size, the signature algorithm, the serial number, the key usage, whether it can issue other certificates, and the SHA-256 and SHA-1 fingerprints, in the same form openssl prints them.",
			"Expired and not yet valid certificates, SHA-1 or MD5 signatures and RSA keys under 2048 bits are flagged. You can also open a .pem, .crt or .cer file, as text or binary (DER).",
		},
		Steps: []string{
			"Paste the certificate or chain, or open the file.",
			"Check the names, issuer and expiry at the top, and any warnings.",
			"Open Fingerprints and usage for the serial, fingerprints and key usage.",
		},
		FAQ: []faq{
			{"How do I get a site's certificate?", "In a terminal, run openssl s_client -connect example.com:443 -showcerts and paste the BEGIN/END CERTIFICATE blocks. Browsers can also export it from the padlock menu."},
			{"What is a SAN?", "The Subject Alternative Name lists every domain name the certificate is valid for. Browsers check this list, not the Common Name (CN)."},
			{"How do I check when a certificate expires?", "Paste it and read Valid until: it shows the date and how many days are left, or how long ago it expired."},
			{"Is it safe to paste a certificate?", "Yes, a certificate is public: every site sends it to every visitor. It is read on your device and not kept after you close the tab. Never paste the private key: this tool refuses one."},
			{"Is my input sent anywhere?", private},
		},
	},
	"hash": {
		About: []string{
			"Get the SHA-1, SHA-256, SHA-384 and SHA-512 hashes of any text or file at once, plus MD5 and CRC32 for matching old checksums. Paste a hash you already have, such as a checksum from a download page, and the matching row turns green: the quickest way to check that a download wasn't changed.",
			"Open or drop a file of up to 1 GB and it is read on your device, never uploaded. Add a key to get HMAC-SHA-256 and the other HMACs instead, for checking webhook signatures. The SRI row is ready for a script tag's integrity attribute.",
			"Text is hashed as UTF-8 using your browser's built-in Web Crypto, so the results match command-line tools like sha256sum.",
		},
		Steps: []string{
			"Type or paste the text, or open or drop a file.",
			"Copy the hash you need, in hex or Base64.",
			"To check a hash, paste it into Compare with: hex in any case, Base64, an SRI value like sha256-… or a whole sha256sum line all work.",
			"For an HMAC, type the key and pick whether it is text, hex or Base64.",
		},
		FAQ: []faq{
			{"How do I check a downloaded file's checksum?", "Drop the file on the text box, then paste the checksum from the download page into Compare with. The matching row turns green. If nothing matches, the file is damaged or not the one the site published."},
			{"Is MD5 safe to use?", "Only for checking that a file arrived whole. MD5 and CRC32 are broken for security: anyone can make two different files with the same value. That's why they are marked checksums only. Use SHA-256 for anything that must not be faked."},
			{"How do I check a webhook signature?", "Paste the exact request body as text, put the signing secret in HMAC key, and compare the HMAC-SHA-256 row with the signature header. The key is never saved, and this page can't make network requests."},
			{"Can a hash be reversed to get the original text?", "No. A hash is one-way. But short or common text can be guessed by trying many inputs, so plain hashes are not a safe way to store passwords."},
			{"Why doesn't my hash match the one from my terminal?", "Usually a hidden newline: echo adds one at the end. Use echo -n, or check for spaces at the start or end of your text."},
			{"Can I get the hash in Base64?", "Yes. Pick Base64 next to Compare with. The SRI row gives SHA-384 in Base64 with sha384- in front, ready for the integrity attribute on a script tag."},
		},
	},
	"regex": {
		About: []string{
			"Write a regular expression and see every match highlighted in your sample text as you type, with each match's position and capture groups listed. Add a replacement to preview the result of a search and replace.",
			"Below the matches, the pattern is explained piece by piece in plain words, indented the way its groups nest, so you can check that it says what you meant.",
			"Add test lines that should match and lines that should not. Every edit re-runs them and shows which pass, so a fix for one case can't quietly break another.",
			"It uses your browser's JavaScript engine. For Python, Go, Java and .NET it writes the pattern as ready-to-paste code and lists what behaves differently there, such as lookbehind in Go or what \\d matches in Python.",
		},
		Steps: []string{
			"Type the pattern, or paste /pattern/flags or a quoted string straight from your code.",
			"Pick flags and paste the text to test against; read the explanation to confirm what it does.",
			"Add should-match and should-not-match lines, then copy the version for your language.",
		},
		FAQ: []faq{
			{"Which regex flavour does this use?", "JavaScript (ECMAScript), the one built into your browser. The Use it in other languages box shows the same pattern for Python, Go, Java and .NET and names the features that differ, such as lookbehind, named groups and Unicode classes."},
			{"How do I use a capture group in the replacement?", "Write $1 for the first group, $2 for the second, or $<name> for a named group like (?<name>...). $& inserts the whole match."},
			{"Why does my pattern only find one match?", "Turn on the g (global) flag. Without it, a regular expression stops at the first match. Tests ignore g and y, so each test line is checked on its own."},
			{"Is the shared link private?", "Copy link puts the pattern, text and tests after the # in the address. Browsers never send that part to a server, so ours never sees them, but anyone you give the link to can. When the page opens, the # part is removed from the address bar."},
			{"What if my pattern freezes the page?", "It can't. The match runs in the background and is stopped after one second, with a note. Patterns with nested repeats such as (a+)+ can take forever on some text; make the repeats more specific."},
		},
	},
	"case": {
		About: []string{
			"Type or paste a name and see it in camelCase, PascalCase, snake_case, CONSTANT_CASE, kebab-case, dot.case, Title Case, Sentence case, lower case and UPPER CASE at once.",
			"It understands input in any of these styles, including camelCase and acronyms like HTTPServer, and converts each line on its own, so you can convert a whole list.",
		},
		Steps: []string{
			"Type or paste your text, one item per line.",
			"Find the case you need in the list.",
			"Click Copy next to it.",
		},
		FAQ: []faq{
			{"When should I use camelCase, snake_case or kebab-case?", "It depends on the language: camelCase for JavaScript and Java variables, PascalCase for classes and types, snake_case for Python and database columns, CONSTANT_CASE for constants, and kebab-case for URLs and CSS classes."},
			{"How are acronyms handled?", "A run of capitals is treated as one word, so HTTPServerError becomes http_server_error and httpServerError."},
			{"Can I convert whole sentences?", "Yes. Title Case, Sentence case, lower case and UPPER CASE keep your punctuation, keep acronyms like NASA and names like iPhone as they are, and in Title Case keep small words such as of, and and the in lower case unless they start a sentence."},
		},
	},
	"words": {
		About: []string{
			"Count words, characters with and without spaces, unique words, UTF-8 bytes, sentences, paragraphs and lines as you type, and see roughly how long the text takes to read or say out loud. The most used words are listed too, which helps you spot repetition.",
			"Emoji count as one character each, Chinese and Japanese text is split into real words, and abbreviations like Dr. or e.g. don't end a sentence.",
		},
		Steps: []string{
			"Type or paste your text.",
			"Read the counts at the top. They update as you type.",
		},
		FAQ: []faq{
			{"How is reading time calculated?", "At 200 words a minute, an average silent reading speed. Speaking time uses 130 words a minute, a comfortable pace for a talk or video."},
			{"Does it count characters with or without spaces?", "Both. Some limits count spaces and some don't, so each number is shown separately."},
			{"Is my text saved?", private},
		},
	},
	"markdown": {
		About: []string{
			"Write Markdown on one side and see it rendered on the other as you type: headings, bold and italic, links, images, lists, task lists, tables, quotes and code blocks. Copy the rendered HTML when you're done.",
			"Handy for checking a README, a pull request description or a document before you post it.",
		},
		Steps: []string{
			"Write or paste Markdown on the left.",
			"Check the preview on the right.",
			"Copy the Markdown or the HTML, or click Share live to write it together.",
		},
		FAQ: []faq{
			{"Does it support tables and task lists?", "Yes: pipe tables, task lists with - [ ] and - [x], strikethrough with ~~ and fenced code blocks, as used on GitHub."},
			{"Is HTML inside my Markdown run?", "No. Any HTML you write is shown as plain text, never run, so the preview is always safe."},
			{"Is my document saved?", "Only in this browser tab, so it survives a page refresh. It is never uploaded unless you click Share live, which asks first."},
		},
	},
	"diff": {
		About: []string{
			"Paste two versions of text or code and see what changed: removed lines in red, added lines in green, with the exact words or characters marked. Fold away unchanged parts, ignore whitespace, case or text that always differs like dates and IDs, and copy changes from one side to the other.",
			"When you need to talk it through, Discuss live opens the diff in a live DevShire session so a teammate can follow along as you type.",
		},
		Steps: []string{
			"Paste the original text on the left and the changed text on the right, open a file, or click Load example.",
			"Choose Split or Unified view.",
			"Jump between changes with the arrow buttons or Alt+↑ and Alt+↓.",
			"Copy the diff as a patch, share a link or save it as a PDF.",
		},
		FAQ: []faq{
			{"Is my text uploaded when I compare?", "No. The comparison runs in your browser. Share links keep both texts inside the link itself, so nothing is stored on our server. Only Discuss live sends the text to a live session, and it asks first."},
			{"Can I compare two files?", "Yes. Click the file icon above either side or drop a file onto it. Syntax colours are picked from the file name."},
			{"Does it compare line endings?", "Line endings (Windows CRLF or Unix LF) are ignored, so a file saved on another system doesn't show every line as changed. When you open or paste two texts whose line endings differ, a note says so, because git and many other tools do count them."},
			{"How do I ignore dates, IDs or whitespace?", "Turn on Ignore whitespace or Ignore case, or type text or a regular expression into Ignore text. Matching parts are treated as equal."},
			{"Can I get the result as a patch file?", "Yes. Copy diff copies a unified diff, the same format git diff produces."},
		},
	},
	"yaml": {
		About: []string{
			"Convert YAML, the format of docker-compose, Kubernetes and GitHub Actions files, into JSON, or JSON into clean YAML. Anchors and aliases are expanded, multi-line text keeps its line breaks, and a file with several documents becomes a JSON list.",
			"YAML has traps. Older tools read yes, no, on and off as true or false, 1.10 as the number 1.1, and 010 as the number 8. The page reads YAML the modern way (1.2) and warns you, with the line number, wherever another tool might read your file differently.",
		},
		Steps: []string{
			"Paste YAML, or open or drop a file.",
			"Read the JSON on the right, and any warnings below it.",
			"Switch to JSON → YAML, or press Swap, to go the other way.",
		},
		FAQ: []faq{
			{"Why does my value show a warning?", "Some YAML tools still follow the older 1.1 rules, where yes, no, on and off mean true or false and numbers like 1.10 lose their last zero. Put quotes around the value to keep it as text everywhere."},
			{"Are comments kept?", "No. JSON has no comments, so they are dropped. Converting back to YAML gives clean YAML without them."},
			{"Is my input sent anywhere?", private},
		},
	},
	"subnet": {
		About: []string{
			"Type an IPv4 or IPv6 address with a prefix, such as 192.168.1.10/24, and see its network address, netmask, wildcard mask, broadcast address, first and last usable host and how many hosts fit.",
			"The prefix is the number of bits that name the network; the rest name hosts. The page shows those bits, and can split the network into smaller subnets of any size.",
		},
		Steps: []string{
			"Type an address with a prefix, or with a netmask such as 255.255.255.0.",
			"Read the network, mask and host range, and copy what you need.",
			"Open Split into smaller networks to plan subnets.",
		},
		FAQ: []faq{
			{"Why are two addresses not usable?", "In IPv4 the first address names the network and the last is for broadcast, so a /24 has 256 addresses but 254 hosts. A /31 and /32 are exceptions, used for links and single hosts."},
			{"Does it work with IPv6?", "Yes. IPv6 has no broadcast address, so every address in the range can be used. A /64 is the usual size for one LAN."},
			{"Is my input sent anywhere?", private},
		},
	},
	"chmod": {
		About: []string{
			"Linux and macOS give every file three sets of permissions: for its owner, its group and everyone else. Each set can read, write and run the file. chmod writes them as three digits such as 755, and ls -l shows them as letters such as rwxr-xr-x.",
			"Type either form, or tick the boxes, and get the other form, the chmod commands, and a plain description. setuid, setgid and the sticky bit are explained, and risky modes such as 777 are flagged.",
		},
		Steps: []string{
			"Type a mode such as 644 or rw-r--r--, pick a common one, or tick the boxes.",
			"Copy the chmod command.",
			"Read the warnings before using a mode that lets everyone write.",
		},
		FAQ: []faq{
			{"What do 644 and 755 mean?", "644 lets the owner read and write and everyone else only read: right for most files. 755 also lets everyone run it or open it: right for programs and folders."},
			{"Why is 777 a bad idea?", "It lets every user and program on the machine change or replace the file. Use 755 or 775 instead."},
			{"Is my input sent anywhere?", private},
		},
	},
	"html-entities": {
		About: []string{
			"Encode turns the characters that mean something in HTML, & < > \" and ', into entities such as &lt;, so text shows on a page as written instead of becoming tags. Tick the box to also write every non-ASCII character, such as é or ✓, as a number.",
			"Decode turns any entity back into its character, named ones such as &nbsp; and &mdash; and numbered ones such as &#169;.",
		},
		Steps: []string{
			"Pick Encode or Decode.",
			"Paste your text.",
			"Copy the result, or press Swap to go back.",
		},
		FAQ: []faq{
			{"Is encoding enough to stop XSS?", "It makes text safe inside HTML content and quoted attributes. It is not enough inside a script tag, a URL or a style, which need their own escaping."},
			{"Is my input sent anywhere?", private},
		},
	},
	"escape": {
		About: []string{
			"Text with quotes, backslashes or line breaks has to be escaped before it can go inside a string in code. Type it once and get it ready for JSON and JavaScript, a template literal, SQL, the shell, a regular expression and a CSV field.",
			"Unescape does the reverse: paste an escaped string, pick the format it came from, and get the plain text back.",
		},
		Steps: []string{
			"Type or paste your text.",
			"Copy the row for the language you need.",
			"Switch to Unescape to read an escaped string.",
		},
		FAQ: []faq{
			{"Should I escape SQL by hand?", "Only for a one-off query you run yourself. In code, always pass values as query parameters; never build SQL from user input."},
			{"Is my input sent anywhere?", private},
		},
	},
	"jsonpath": {
		About: []string{
			"Type a JSONPath query and see every match in your JSON as you type. Use it to try a query before you put it in code, a test or a config such as kubectl -o jsonpath.",
			"Wildcards, deep scan (..), slices, unions and filters such as ?(@.price < 10) all work. Filters are read by the page, never run as code.",
		},
		Steps: []string{
			"Paste JSON, or open a file.",
			"Type a query such as $.store.books[*].title.",
			"Switch to Paths to see where each match sits.",
		},
		FAQ: []faq{
			{"Do I need the $ at the start?", "No. If you leave it out, the page adds it for you."},
			{"Which filter operators work?", "== != < <= > >= and =~ with a regular expression, joined with && and ||, plus ! for not."},
			{"Is my input sent anywhere?", private},
		},
	},
	"json-schema": {
		About: []string{
			"Paste a JSON Schema and some JSON, and see every place the JSON breaks the schema, with the path and the rule. Use it to check API payloads, config files and test fixtures.",
			"Keywords from drafts 2020-12, 2019-09 and 7 are checked, including $ref inside the schema, formats such as email and date, and if, then and else. A $ref that points to another URL is listed, never fetched.",
		},
		Steps: []string{
			"Paste the schema on the left and the JSON on the right.",
			"Read each error under the boxes.",
			"No schema yet? Paste sample JSON and press Schema from data.",
		},
		FAQ: []faq{
			{"Why is a keyword listed as not checked?", "The page shows keywords it does not know, so a typo such as requird does not pass in silence."},
			{"Is the made schema final?", "No. It is a starting point from one sample. Add required fields, formats and limits by hand."},
			{"Is my input sent anywhere?", private},
		},
	},
	"toml": {
		About: []string{
			"Convert TOML, the format of Cargo.toml, pyproject.toml and many app configs, into JSON, or JSON into TOML. The page follows TOML 1.0 and shows the line of each mistake, such as a key set twice.",
			"Dates and times stay as written, and integers too big for JavaScript are kept whole.",
		},
		Steps: []string{
			"Paste TOML, or open a file.",
			"Read the JSON, or the error with its line.",
			"Switch to JSON → TOML, or press Swap, to go the other way.",
		},
		FAQ: []faq{
			{"Are comments kept?", "No. JSON has no comments, so they are dropped."},
			{"Why does JSON → TOML fail on null?", "TOML has no null. Remove the key or give it a value."},
			{"Is my input sent anywhere?", private},
		},
	},
	"xml": {
		About: []string{
			"Format XML with clean indents, minify it to one line, or turn it into JSON. If the XML is broken, the page shows the line and what is wrong, such as a tag that is never closed or a bare &.",
			"Comments, CDATA and the XML declaration are kept. DTDs are kept as text and never expanded.",
		},
		Steps: []string{
			"Paste XML, or open a file.",
			"Pick Format, Minify or To JSON.",
			"Copy or download the result.",
		},
		FAQ: []faq{
			{"How do attributes look in JSON?", "As keys that start with @. Text next to child tags goes under #text, and a tag used more than once becomes a list."},
			{"Does it check against an XSD?", "No. It checks that the XML is well formed, not that it follows a schema."},
			{"Is my input sent anywhere?", private},
		},
	},
	"docker-compose": {
		About: []string{
			"Paste a compose.yaml or docker-compose.yml and find the mistakes that make docker compose up fail or act strangely: a typo in a key, two services on the same host port, depends_on pointing at a service that does not exist, a loop in depends_on, or a volume or network that is never declared.",
			"Each problem shows its line, and a typo shows the key you probably meant.",
		},
		Steps: []string{
			"Paste the compose file, or open it.",
			"Click a line number to jump to the problem.",
			"Fix it in the box and see the list update.",
		},
		FAQ: []faq{
			{"Why is version a warning?", "Docker Compose no longer uses the top-level version key, and prints a warning when it sees one. You can delete it."},
			{"Does it pull images or read .env?", "No. It only reads the file you paste. Values with ${VARS} are skipped where they could change the result."},
			{"Is my input sent anywhere?", private},
		},
	},
	"log": {
		About: []string{
			"Paste a log and see at a glance how many errors, warnings and info lines it has, which messages repeat most, and the time it covers. Click a count to see only those lines, or type to filter.",
			"Plain lines with a level word, JSON lines and stack traces are read. A stack trace stays with the line above it.",
		},
		Steps: []string{
			"Paste a log, or open a log file.",
			"Click Errors or Warnings to filter.",
			"Read the top repeated messages to find the noisy one.",
		},
		FAQ: []faq{
			{"How are repeats grouped?", "Numbers, ids, IP addresses and times are ignored, so the same message with a new id counts as one."},
			{"How big a log can I paste?", "Several megabytes work. The list shows the first 500 matching lines; filter to narrow it down."},
			{"Is my input sent anywhere?", private},
		},
	},
	"env": {
		About: []string{
			"Paste a .env file and find duplicate keys, bad names, spaces around =, quotes that never close and ${VARS} that are never set. Paste your .env.example too, to see which keys are missing.",
			"You can also turn the file into JSON, YAML, a compose environment block, docker run flags or shell exports. Secrets can be hidden on screen.",
		},
		Steps: []string{
			"Paste the .env file.",
			"Read the problems, and click a line number to jump there.",
			"Pick a format to convert, or paste .env.example to compare.",
		},
		FAQ: []faq{
			{"Is my .env saved or sent?", "No. The text is never saved, not even in this browser, and never leaves this page. Close the tab and it is gone."},
			{"Which value wins when a key is set twice?", "The last one, the same as most .env loaders."},
		},
	},
	"qr-code": {
		About: []string{
			"Type a link or any text and the QR code appears as you type. Switch to Wi-Fi to make a code that joins a network when a phone scans it.",
			"Pick the error correction level and the colors, then download a PNG at the size you need, or an SVG that stays sharp at any size.",
		},
		Steps: []string{
			"Type the link or text, or pick Wi-Fi and fill in the network.",
			"Pick the error correction level and colors.",
			"Download PNG or SVG.",
		},
		FAQ: []faq{
			{"Is my Wi-Fi password saved or sent?", "No. It is never saved, not even in this browser, and never leaves this page. The code is drawn on your device."},
			{"Do these codes expire?", "No. The text is inside the code itself; there is no link through our site that could stop working."},
		},
	},
	"image": {
		About: []string{
			"Open or drop an image and save it as WebP, JPEG or PNG. Set the quality and a new width, and see the new size before you download.",
			"The image is drawn again on a canvas, so saved copies carry no EXIF data: camera details and GPS location are left out.",
		},
		Steps: []string{
			"Open or drop an image.",
			"Pick the format, quality and width.",
			"Download it, or copy it as a data URI.",
		},
		FAQ: []faq{
			{"Is my image uploaded?", "No. It is read and converted in this tab only. Nothing is sent to our server."},
			{"Which format is smallest?", "WebP is usually smallest for photos and screenshots. PNG keeps every pixel but is often the largest."},
		},
	},
	"json-code": {
		About: []string{
			"Paste JSON, such as an API response, and get matching types in Go, Python, Rust, Java or C#. Nested objects become their own types.",
			"Keys that are missing from some items, or null, become optional. Keys that are not valid names keep their JSON name with a tag.",
		},
		Steps: []string{
			"Paste JSON or open a file.",
			"Pick the language and name the top type.",
			"Copy or download the code.",
		},
		FAQ: []faq{
			{"Is my JSON sent anywhere?", private},
			{"What if a list mixes types?", "Objects in a list are merged into one type. Other mixed values become a general type, such as any or object."},
		},
	},
	"lines": {
		About: []string{
			"Paste a list and sort it A to Z, Z to A, by number or by length. Remove repeated lines, empty lines and extra spaces, or reverse the order.",
			"The count shows how many lines you had, how many are left and how many were repeats.",
		},
		Steps: []string{
			"Paste the lines.",
			"Pick a sort and tick what to clean.",
			"Copy the result.",
		},
		FAQ: []faq{
			{"Is my text sent anywhere?", private},
			{"Does Ignore case keep the first spelling?", "Yes. With Remove repeats and Ignore case, the first spelling of each line is kept."},
		},
	},
	"fake-data": {
		About: []string{
			"Write one field per line, such as email or signed_up: date, and get realistic test rows as JSON, CSV, SQL inserts or JSON lines.",
			"Use your own lists with plan: free|pro|team. The same fields give the same rows until you click New data, so tests stay repeatable.",
		},
		Steps: []string{
			"List the fields, or click a type to add it.",
			"Pick the format and the number of rows.",
			"Copy or download the data.",
		},
		FAQ: []faq{
			{"Are these real people?", "No. Names, emails and phone numbers are made up from small lists, and emails use example domains."},
			{"Is anything sent to a server?", private},
		},
	},
	"hidden-chars": {
		About: []string{
			"Paste text or code to find characters you cannot see: zero-width spaces, direction marks, odd spaces, control characters and look-alike letters.",
			"Each one is listed with its code and line, and marked in the text. Pick which kinds to remove and copy the cleaned text.",
		},
		Steps: []string{
			"Paste the text or code.",
			"Read the list and click a line to jump there.",
			"Pick what to fix and copy the cleaned text.",
		},
		FAQ: []faq{
			{"Is my text sent anywhere?", private},
			{"What is Trojan Source?", "Direction marks can reorder how code is shown, so it reads differently from how it runs. Remove them from source code."},
		},
	},
	"contrast": {
		About: []string{
			"Enter a text color and a background to see the contrast ratio and whether it passes WCAG AA and AAA for body text, large text and icons.",
			"When it fails, you get the closest text color that passes, with the same hue, ready to use or copy.",
		},
		Steps: []string{
			"Enter or pick the text and background colors.",
			"Read the ratio and the grades.",
			"Use a suggested color if it fails.",
		},
		FAQ: []faq{
			{"Which ratio do I need?", "WCAG AA asks for 4.5:1 for body text and 3:1 for large text and icons. AAA asks for 7:1 and 4.5:1."},
			{"Do see-through colors work?", "Yes. A color with alpha is first blended onto the background, then checked."},
		},
	},
	"bcrypt": {
		About: []string{
			"Make a bcrypt hash of a password with the cost you choose, or paste a hash and a password to check whether they match.",
			"The version, cost and salt of a hash are shown, with a warning when the cost is too low. The hashing runs in the background so the page stays smooth.",
		},
		Steps: []string{
			"Type a password, pick the cost and press Hash.",
			"Or paste a hash and type a password to check it.",
			"Copy the hash.",
		},
		FAQ: []faq{
			{"Is my password saved or sent?", "No. Passwords are never saved, not even in this browser, and never leave this page. There is no share link."},
			{"Why do two hashes of the same password differ?", "Each hash has its own random salt. Both still match the password."},
			{"Why only 72 bytes?", "bcrypt reads at most 72 bytes of a password and ignores the rest."},
		},
	},
	"user-agent": {
		About: []string{
			"Every browser, app and bot sends a User-Agent line with each request. This tool reads it and shows the browser and its version, the engine, the system, the device and any bot.",
			"Paste many lines from a server log to count them by kind. When you open the page, your own browser is shown, with the extra details it shares as client hints.",
		},
		Steps: []string{
			"Paste a User-Agent, or press Mine for your own.",
			"Read the browser, system and device.",
			"Paste a log column to count each kind.",
		},
		FAQ: []faq{
			{"Why does it say Windows 10 or 11?", "Windows 11 browsers still send Windows NT 10.0. Your own browser's client hints, shown below the result, can tell them apart."},
			{"Why is my Mac version wrong?", "Browsers freeze macOS at 10.15.7 and Android at 10 in this line for privacy. The real version is usually newer."},
			{"Is anything sent?", "No. The text is read in your browser only."},
		},
	},
	"keycode": {
		About: []string{
			"Press any key to see what a keyboard event reports: event.key (the character or name), event.code (the physical key), the old keyCode, the location such as left or right Shift, and the modifiers held.",
			"A ready if-statement for your JavaScript is shown for each key, and the last few keys stay listed.",
		},
		Steps: []string{
			"Click the keyboard box.",
			"Press a key or a combination.",
			"Copy the value or the if-statement you need.",
		},
		FAQ: []faq{
			{"key or code: which should I use?", "Use event.key for what the key types, such as a or Enter. Use event.code for the key's place on the keyboard, such as KeyW for games."},
			{"Is keyCode still OK?", "It still works but is deprecated. Prefer key or code in new code."},
			{"Are my keys saved or sent?", "No. They stay on this page and are gone when you leave."},
		},
	},
	"semver": {
		About: []string{
			"Semantic versions look like 1.4.2: major, minor and patch. A range such as ^1.4.0 in package.json says which versions an install may pick.",
			"Type a range and paste versions to see which ones match, the highest match, and what the range means in plain comparators. It follows npm's rules, including for pre-releases.",
		},
		Steps: []string{
			"Type a range such as ^1.4.0.",
			"Paste versions, for example from npm view <package> versions.",
			"Read the matches and the highest one.",
		},
		FAQ: []faq{
			{"What is the difference between ^ and ~?", "^1.4.0 allows any 1.x from 1.4.0 up. ~1.4.0 allows only 1.4.x. Below 1.0.0, ^ is stricter: ^0.4.0 means 0.4.x."},
			{"Why does 2.0.0-rc.1 not match ^1.0.0?", "Pre-releases only match when the range names a pre-release of the same version, so installs don't pick them by surprise."},
		},
	},
	"markdown-table": {
		About: []string{
			"Paste CSV, cells copied from Excel or Google Sheets, or a JSON list of objects, and get a Markdown table with lined-up columns, ready for a README, an issue or docs.",
			"Numbers are right-aligned on their own, or pick an alignment. Paste an existing Markdown table to tidy it, or copy any table back as CSV.",
		},
		Steps: []string{
			"Paste the data.",
			"Pick an alignment if you want one.",
			"Copy the Markdown.",
		},
		FAQ: []faq{
			{"Does it work with Excel?", "Yes. Copy the cells and paste them here. Excel and Sheets copy cells with tabs between them, which works like CSV."},
			{"What happens to | in a cell?", "It is written as \\| so the table stays intact. Line breaks become <br>."},
		},
	},
	"css-units": {
		About: []string{
			"Convert a CSS length between px, rem, em, %, pt, vw, vh and print units, using your own root font size, parent font size and screen size.",
			"The fluid size part builds a clamp() value that grows smoothly from one size on a small screen to another on a wide screen, and shows the size at common widths.",
		},
		Steps: []string{
			"Type a length such as 24px or 1.5rem.",
			"Adjust the root size and the screen if yours differ.",
			"For fluid sizes, set the smallest and largest size and the two widths, then copy the clamp().",
		},
		FAQ: []faq{
			{"What is the difference between rem and em?", "rem is relative to the root font size of the page (usually 16px). em is relative to the parent's font size, so it compounds when nested."},
			{"Why rem + vw in clamp()?", "Using only vw stops text from growing when people zoom. Adding a rem part keeps browser zoom working."},
		},
	},
	"hex": {
		About: []string{
			"See the bytes behind text or any file as a hex dump: the offset, sixteen bytes in hex, and the printable characters. Text is read as UTF-8, so you can see how characters such as ✓ are stored.",
			"Copy the bytes as plain hex, \\x escapes, a C array or Base64, or switch direction to turn hex back into text.",
		},
		Steps: []string{
			"Type text, or open or drop a file.",
			"Read the dump.",
			"Copy the bytes in the form you need.",
		},
		FAQ: []faq{
			{"Is my file uploaded?", "No. It is read in your browser and never leaves this page."},
			{"What hex can I paste?", "Pairs of 0–9 and a–f, with or without spaces, commas, 0x, \\x or C array braces."},
		},
	},
	"css": {
		About: []string{
			"Paste CSS from a minified file, a browser's dev tools or an old project and get it back with clean indents: one rule per line and one property per line.",
			"Switch to Minify to shrink it for production. Strings, url() values and /*! licence */ comments are kept.",
		},
		Steps: []string{"Paste your CSS.", "Pick Format or Minify.", "Copy the result."},
		FAQ: []faq{
			{"Does it change what my CSS does?", "No. It only changes spaces, line breaks and comments; selectors and values stay the same."},
			{"Does it support nesting and @media?", "Yes. Blocks inside blocks are indented one more step."},
		},
	},
	"html": {
		About: []string{
			"Paste HTML and get it indented so the structure is easy to follow. Short elements such as a list item or a heading stay on one line.",
			"Minify removes comments and the spaces between blocks. The content of pre, textarea, script and style is kept as it is.",
		},
		Steps: []string{"Paste your HTML.", "Pick Format or Minify.", "Copy the result."},
		FAQ: []faq{
			{"Is it safe to paste a page?", "Yes. The HTML is read as text only; no script in it runs and nothing loads."},
			{"Will minifying break my layout?", "Spaces between inline elements such as links and bold text are kept, so text reads the same."},
		},
	},
	"html-jsx": {
		About: []string{
			"Paste HTML or an SVG icon and get JSX you can drop into a React component: class becomes className, for becomes htmlFor, and style becomes an object.",
			"Tags such as <br> and <img> are closed, SVG attributes like stroke-width become strokeWidth, and braces in text are escaped.",
		},
		Steps: []string{"Paste HTML or SVG.", "Tick As a component if you want a whole function.", "Copy the JSX."},
		FAQ: []faq{
			{"What happens to onclick?", "It becomes onClick with an arrow function around the old code. Check it, because this works differently in React."},
			{"Why defaultValue?", "In React, value on an input without onChange makes it read-only. defaultValue keeps it editable."},
		},
	},
	"svg": {
		About: []string{
			"SVG files from design tools carry comments, editor data, unused ids and long decimals. This removes them and rounds numbers, so files get much smaller.",
			"Scripts and event handlers are removed too. Copy the result as an SVG, a data URI for CSS, or a React component.",
		},
		Steps: []string{"Paste an SVG, or open or drop the file.", "Check the picture.", "Copy it in the form you need, or download it."},
		FAQ: []faq{
			{"Is my file uploaded?", "No. It is read and shown in your browser only."},
			{"The picture looks different. Why?", "Fewer decimals can move tiny details. Pick 3 decimals for detailed drawings."},
		},
	},
	"gradient": {
		About: []string{
			"Make a CSS gradient by picking colours and dragging where each sits, or build a box shadow from up to four layers.",
			"The preview updates as you drag. Copy the CSS line when it looks right.",
		},
		Steps: []string{"Pick Gradient or Shadow.", "Drag the sliders and pick colours.", "Copy the CSS."},
		FAQ: []faq{
			{"Why use several shadow layers?", "Real shadows are soft far away and sharp close up. A few layers at different sizes look more natural than one."},
			{"Do these work in every browser?", "Yes. Linear, radial and conic gradients and box-shadow work in all current browsers."},
		},
	},
	"gitignore": {
		About: []string{
			"Pick the languages, frameworks, system and editor your project uses and get one .gitignore with each part labelled.",
			"Rules that appear in more than one part are listed once.",
		},
		Steps: []string{"Click what your project uses.", "Check the file.", "Copy it or download it into your project folder."},
		FAQ: []faq{
			{"A file is already in git. Why is it not ignored?", "A .gitignore only affects untracked files. Run git rm --cached on the file, then commit."},
			{"Should I commit .env?", "No. Commit a .env.example with dummy values instead; the Env and secrets part keeps it."},
		},
	},
	"totp": {
		About: []string{
			"Test two-factor login while you build it: see the current code for a secret, the previous and next ones, and check whether a code matches.",
			"Make a QR code for the secret to scan with an authenticator app. Codes follow RFC 6238, the standard most apps use.",
		},
		Steps: []string{"Paste a Base32 secret or an otpauth:// link, or press New secret.", "Read the code before the bar runs out.", "Type a code to check it."},
		FAQ: []faq{
			{"Is my secret saved?", "No. It is never saved, sent or put in the address. Use test secrets, not the keys for your real accounts."},
			{"Why does my app show a different code?", "Check the digits, period and algorithm, and that the clock on both devices is right."},
		},
	},
	"encrypt": {
		About: []string{
			"Lock text with a password so only someone with the password can read it. It uses AES-256-GCM with a key made from your password (PBKDF2-SHA-256, 600,000 rounds).",
			"The result is Base64 that you can paste anywhere. It is different each time, even for the same text and password.",
		},
		Steps: []string{"Type the text and a password.", "Copy the encrypted text.", "To read it, pick Decrypt, paste it and type the same password."},
		FAQ: []faq{
			{"Is anything saved or sent?", "No. The text, password and result stay on this page and are gone when you leave."},
			{"I lost the password. Can it be recovered?", "No. There is no back door, so keep the password somewhere safe."},
		},
	},
	"js": {
		About: []string{"Tidy messy or minified JavaScript and TypeScript with one consistent style, or shrink it for production. Comments stay on their lines, and line breaks that change meaning are kept when minifying."},
		Steps: []string{"Paste your code.", "Pick Format or Minify, and an indent.", "Copy the result."},
		FAQ: []faq{
			{"Is my code run or sent?", "No. It is only read as text on this page."},
			{"Does it rename variables?", "No. Minify removes spaces and comments only, so the code behaves the same and stays readable in errors."},
		},
	},
	"docker-run": {
		About: []string{"Turn one or more docker run commands into a compose.yaml. Ports, volumes, environment, restart policy, networks, health checks, limits and more are mapped to their Compose keys."},
		Steps: []string{"Paste docker run commands (backslash line breaks are fine).", "Read any notes under the result.", "Copy or download compose.yaml, or check it in the Compose Validator."},
		FAQ: []faq{
			{"Why are networks external?", "docker run expects a network to exist already. Remove external: true to let Compose create it."},
			{"What about secrets in -e values?", "They are copied as written. Move real secrets to an env file before you commit the file."},
		},
	},
	"meta": {
		About: []string{"Write the tags that control how a page looks in search results and when its link is shared: title, description, canonical URL, Open Graph and Twitter / X cards."},
		Steps: []string{"Fill in the fields, or paste a page’s HTML under Read from HTML.", "Check the preview and the length notes.", "Copy the tags into your page’s <head>."},
		FAQ: []faq{
			{"Why is the image only a placeholder?", "This page never loads outside images, so nothing is fetched. The real apps load your image from its URL."},
			{"How big should the image be?", "1200×630 pixels works well for most apps."},
		},
	},
	"easing": {
		About: []string{"Shape a cubic-bezier timing curve by dragging two handles and watch a dot move with it next to a linear one. Copy the result as a CSS value, transition, animation or Tailwind class."},
		Steps: []string{"Pick a preset or drag the handles.", "Set the duration and press Play.", "Copy the line you need."},
		FAQ: []faq{
			{"Can the curve go past the ends?", "Yes. Drag a handle above or below the box for overshoot or anticipation."},
			{"Which ease should I use?", "Ease-out feels quick for things entering the screen; ease-in suits things leaving."},
		},
	},
	"favicon": {
		About: []string{"Make every favicon a site needs from a letter, emoji or picture: favicon.ico, PNG sizes, the Apple touch icon, Android icons and site.webmanifest, downloaded as one .zip with the HTML to paste."},
		Steps: []string{"Pick Letter and choose colours and shape, or pick Picture and open an image.", "Check the sizes and the tab preview.", "Download the .zip and paste the HTML into your <head>."},
		FAQ: []faq{
			{"Is my picture uploaded?", "No. It is drawn on this page and never leaves your device."},
			{"Where do the files go?", "In your site’s root folder, so /favicon.ico works."},
		},
	},
	"palette": {
		About: []string{"Build 11-step shade scales (50 to 950) for your colours on an even OKLCH lightness ladder, see matching colours, and export them for CSS, Tailwind 4 or 3, SCSS or JSON."},
		Steps: []string{"Set your colours and names.", "Click a shade to copy it, or a matching colour to add it.", "Pick an export format and copy."},
		FAQ: []faq{
			{"Why OKLCH?", "Its lightness matches what eyes see, so the same step looks equally light across colours."},
			{"Is my colour kept exactly?", "Yes. It takes the step nearest its lightness unchanged."},
		},
	},
	"lorem": {
		About: []string{"Placeholder text for designs and layouts, as paragraphs, sentences, words or list items, in plain text or HTML."},
		Steps: []string{"Pick how many and of what.", "Turn HTML on if you need tags.", "Copy, or press New text for a fresh set."},
		FAQ: []faq{
			{"What does Lorem ipsum mean?", "It comes from a Latin text by Cicero, scrambled so readers look at the layout, not the words."},
			{"Is the text random?", "Yes. Press New text for a fresh set. Keep \"Start with Lorem ipsum\" on if you want the classic opening."},
		},
	},
	"slug": {
		About: []string{"Turn titles into clean, URL-safe slugs. Accents become plain letters, symbols are dropped, and you choose the separator, case and maximum length."},
		Steps: []string{"Type a title, or many, one per line.", "Pick the separator and options.", "Copy the slugs."},
		FAQ: []faq{
			{"What about non-Latin text?", "Letters with accents and common ligatures are converted; other scripts are kept as they are, which modern URLs allow."},
			{"Why limit the length?", "Short slugs are easier to read and share. The cut happens at a word break, so no word is left half-done."},
		},
	},
	"text-encode": {
		About: []string{"See text as binary, hex, octal, decimal bytes, Unicode code points, JavaScript escapes, the NATO alphabet, Morse code, ROT13 and Roman numerals at once, or paste any of them to decode."},
		Steps: []string{"Type text to see every format.", "Copy the one you need.", "Switch to Decode and paste a code to read it back."},
		FAQ: []faq{
			{"Which text encoding is used?", "UTF-8 for the byte formats, so emoji and accents work."},
			{"Is ROT13 encryption?", "No. Anyone can undo it; it only hides spoilers."},
		},
	},
	"har": {
		About: []string{"Open a HAR file saved from browser DevTools to see every request with status, size, time and a waterfall. It also finds cookies, tokens and passwords in the file and can download a cleaned copy for sharing."},
		Steps: []string{"In DevTools, open the Network panel and choose Save all as HAR.", "Open or drop the file here and filter the requests.", "Before sharing, press Download cleaned HAR."},
		FAQ: []faq{
			{"Is the file uploaded?", "No. It is read on this page only and is never saved or sent."},
			{"What does cleaning remove?", "Authorization and API key headers, cookies, token and password values in URLs, forms and JSON bodies."},
		},
	},
	"csp": {
		About: []string{"Check a Content-Security-Policy for unsafe sources, typos, missing directives and deprecated parts, with a plain fix for each. Then copy it as a header, meta tag, nginx or Apache line."},
		Steps: []string{"Paste a policy, or start from a preset.", "Fix the problems and warnings.", "Pick where it goes and copy it."},
		FAQ: []faq{
			{"Header or meta tag?", "Prefer the header. A meta tag cannot set frame-ancestors, report-to or Report-Only."},
			{"How do I roll it out safely?", "Send it as Content-Security-Policy-Report-Only first and watch the reports."},
		},
	},
	"http-headers": {
		About: []string{"Make an Authorization: Basic header from a username and password, or read one back. Or paste raw request or response headers to see what each does, find weak security headers and copy them as JSON, cURL or fetch."},
		Steps: []string{"Pick Basic auth or Read headers.", "Type credentials, or paste headers.", "Copy the header or the format you need."},
		FAQ: []faq{
			{"Is Basic auth safe?", "Only over HTTPS. The header is Base64, which anyone can decode."},
			{"Is anything saved?", "No. Passwords and pasted headers stay on this page and are gone when you leave."},
		},
	},
	"http-status": {
		About: []string{
			"Every HTTP response starts with a three-digit status code. The first digit gives the class: 1xx information, 2xx success, 3xx redirect, 4xx a problem with the request, 5xx a problem on the server.",
			"Search by number, by class such as 4xx, or by words such as redirect or cache. Each code has a short note on when it is used, and codes that browsers and caches may store by default are marked.",
		},
		Steps: []string{
			"Type a code, a class or a few words.",
			"Read the matching codes, grouped by class.",
			"Copy the code and its name.",
		},
		FAQ: []faq{
			{"What is the difference between 401 and 403?", "401 means you are not signed in, or your credentials are wrong. 403 means the server knows who you are but you are not allowed."},
			{"Should I use 301 or 308?", "Both mean moved for good. 308 keeps the method, so a POST stays a POST; 301 may turn it into a GET."},
			{"Is my input sent anywhere?", private},
		},
	},
}
