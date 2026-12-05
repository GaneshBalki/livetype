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

const private = "No. Everything runs in your browser on your own device. Nothing you type or paste is sent to our server, logged or saved."

var guides = map[string]*guide{
	"json": {
		About: []string{
			"Paste JSON from an API response, a log line or a config file and get it back neatly indented, or squeezed onto one line for a request body. If the JSON is broken, you see the line and column where it went wrong instead of a vague error.",
			"Sort keys puts every object's keys in A to Z order, which makes two similar files much easier to compare in the diff checker.",
		},
		Steps: []string{
			"Paste your JSON into the input box, or click Example to try it.",
			"Pick Format (2 spaces, 4 spaces or tabs) or Minify.",
			"Turn on Sort keys if you want a stable order.",
			"Copy the result, or click Share live to walk someone through it.",
		},
		FAQ: []faq{
			{"How do I find the error in invalid JSON?", "The formatter shows the line and column where parsing stopped. Common causes are a trailing comma, single quotes instead of double quotes, or a missing closing bracket."},
			{"What is the difference between formatting and minifying JSON?", "Formatting adds line breaks and indentation so people can read it. Minifying removes all extra spaces so the JSON is as small as possible for sending over a network. The data is the same either way."},
			{"Is my JSON uploaded anywhere?", private},
			{"Does sorting keys change my data?", "No. JSON objects have no meaningful key order, so sorting only changes how the text looks. Arrays keep their order."},
		},
	},
	"json-compare": {
		About: []string{
			"Paste two versions of a JSON document, such as an API response before and after a change or two config files, and get a list of every value that was added, removed or changed. Each one shows its path, like .order.items[0].qty, with the old and new value.",
			"It compares the data, not the text. Key order, spacing, indentation and number formats like 1 and 1.0 don't count as changes, so you only see what really differs.",
		},
		Steps: []string{
			"Paste the original JSON on the left and the changed JSON on the right, or click Example.",
			"Read the list of differences below: added, removed and changed, each with its path.",
			"Click Copy path to grab one path, or Copy to take the whole list as text.",
		},
		FAQ: []faq{
			{"Does key order matter when comparing JSON?", "No. JSON objects have no order, so {\"a\":1,\"b\":2} and {\"b\":2,\"a\":1} count as the same. Only values that really differ are listed."},
			{"How are arrays compared?", "Item by item, by position. If an item is inserted in the middle of a list, the items after it show as changed. To compare the text line by line instead, use the Diff Checker."},
			{"What does a path like .items[0].qty mean?", "It points to one value: the qty key, inside the first item (counting from 0) of the items list. The same path works in jq."},
			{"Is my JSON uploaded anywhere?", private},
		},
	},
	"json-csv": {
		About: []string{
			"Turn a JSON array of objects into a CSV file you can open in Excel or Google Sheets, or turn a CSV export back into JSON for code. Each object becomes a row and each key a column; nested objects become dotted columns like team.name.",
			"Values with commas, quotes or line breaks are quoted the standard way (RFC 4180), so the file opens cleanly. Paste an API reply like {\"data\": [...]} and the list inside is found for you.",
		},
		Steps: []string{
			"Choose JSON → CSV or CSV → JSON.",
			"Paste your data on the left, or click Example.",
			"Pick a separator if you need semicolons or tabs.",
			"Copy the result or click Download to save a .csv or .json file.",
		},
		FAQ: []faq{
			{"How are nested objects and arrays converted to CSV?", "Nested objects are flattened into dotted column names, so {\"user\":{\"name\":\"Asha\"}} gives a user.name column. Arrays stay as JSON text in a single cell, so no data is lost."},
			{"Will the CSV open correctly in Excel?", "Yes. The download includes a marker that tells Excel the file is UTF-8, so accents and emoji display correctly. If your Excel expects semicolons, pick Semicolon as the separator."},
			{"Are numbers kept as numbers when converting CSV to JSON?", "Yes, with Numbers and true/false as JSON types turned on. Values like 007 and very long IDs stay as text so they don't change."},
			{"Is my data uploaded anywhere?", private},
		},
	},
	"curl": {
		About: []string{
			"Paste a curl command and get the same HTTP request as JavaScript fetch, Python requests or Go net/http code. Headers, JSON and form bodies, file uploads, basic auth, cookies and -k are all carried over.",
			"The quickest way to get a command is from your browser: in DevTools, open the Network tab, right-click a request and choose Copy as cURL. Both the bash and the Windows (cmd) versions work. The conversion runs in your browser, so tokens and cookies in the command are never uploaded.",
		},
		Steps: []string{
			"Paste a curl command, or click Example.",
			"Pick JavaScript fetch, Python requests or Go net/http.",
			"Copy the code. Any notes, like a body read from a file, are shown above it.",
		},
		FAQ: []faq{
			{"Which curl options are supported?", "The ones that shape a request: -X, -H, -d, --data-raw, --data-binary, --data-urlencode, --json, -F, -u, -b, -A, -e, -G, -I and -k. Options that only change curl's own output, like -s, -o or --compressed, are skipped."},
			{"Why does curl -d send a POST?", "curl switches to POST whenever there is a body, and sends it as application/x-www-form-urlencoded unless you set a Content-Type. The generated code does the same. Add -G to send the data in the URL as a GET instead."},
			{"Why are some headers missing in the browser?", "Browsers don't let fetch set Cookie, User-Agent, Referer or Host. The fetch code keeps them, with a note, because they still work in Node.js 18 and later."},
			{"Is my command uploaded?", private},
		},
	},
	"sql": {
		About: []string{
			"Paste a long one-line query and get it back laid out one clause per line: SELECT, FROM, JOIN, WHERE, GROUP BY and ORDER BY each start a line, conditions break at AND and OR, and subqueries are indented.",
			"Choose upper-case or lower-case keywords and 2 spaces, 4 spaces or tabs, or Minify a formatted query back to one line. Strings, quoted names and comments are kept as they are.",
		},
		Steps: []string{
			"Paste your SQL, or click Example.",
			"Pick keyword case and indent, or switch to Minify.",
			"Copy the result, or click Share live to walk someone through the query.",
		},
		FAQ: []faq{
			{"Which SQL dialects does it handle?", "Everyday SELECT, INSERT, UPDATE, DELETE and WITH queries from PostgreSQL, MySQL, SQLite and SQL Server. It formats by keywords, so most dialect extras like :: casts, :name parameters and backtick names pass through unchanged."},
			{"Does it change what my query does?", "No. Only spaces, line breaks and keyword case change. Strings, numbers, names and comments stay exactly as typed."},
			{"Does it check that my SQL is valid?", "No. It lays out what you paste without running or validating it, so a typo is formatted as written."},
			{"Is my query uploaded?", private},
		},
	},
	"cron": {
		About: []string{
			"Paste a cron schedule like */15 9-17 * * 1-5 and read it in plain English, then check the next five times it will run. It understands ranges, steps, lists, month and weekday names, and shortcuts like @daily and @hourly.",
			"You can paste a whole crontab line, command included. Times are shown in your own time zone or in UTC, which is what most servers use.",
		},
		Steps: []string{
			"Type or paste a cron schedule, or pick a common one from the list.",
			"Read the plain-English meaning and the next run times.",
			"Switch between Local time and UTC to match your server.",
			"Check the Fields table to see what each part means.",
		},
		FAQ: []faq{
			{"What are the five fields in a cron expression?", "In order: minute (0–59), hour (0–23), day of the month (1–31), month (1–12 or JAN–DEC) and day of the week (0–7, where 0 and 7 are Sunday, or SUN–SAT)."},
			{"What does */15 mean in cron?", "Every 15th value of that field. In the minute field, */15 runs at minutes 0, 15, 30 and 45 of every hour."},
			{"What if both day of month and day of week are set?", "Cron runs when either one matches. 0 9 1 * MON runs at 09:00 on the 1st of every month and also every Monday."},
			{"Does it support seconds or Quartz cron?", "No. It reads the standard 5-field format used by Linux crontab, Kubernetes CronJobs and GitHub Actions. Quartz and Spring add a seconds field and symbols like ? and L."},
		},
	},
	"timestamp": {
		About: []string{
			"A Unix timestamp counts the time since 1 January 1970 in UTC. Paste one and see it as a normal date in UTC, in your own time zone and in ISO 8601, plus how long ago or how far ahead it is.",
			"It works the other way too: type a date and get the timestamp in seconds and milliseconds.",
		},
		Steps: []string{
			"Paste a timestamp, an ISO date, or a date like 2026-11-27 14:30.",
			"The unit (seconds, milliseconds or microseconds) is detected from the number of digits.",
			"Copy any value with its Copy button, or click Use now for the current time.",
		},
		FAQ: []faq{
			{"How do I know if a timestamp is in seconds or milliseconds?", "Count the digits. Timestamps for today's dates have 10 digits in seconds, 13 in milliseconds and 16 in microseconds. The converter detects this for you."},
			{"Which time zone does a Unix timestamp use?", "None. A Unix timestamp is the same moment everywhere. Only the way it is shown as a date depends on the time zone, which is why both UTC and your local time are listed."},
			{"Is the local time shown in my time zone?", "Yes. Local time uses the time zone set on your device, so each visitor sees their own."},
		},
	},
	"color": {
		About: []string{
			"Convert any CSS color between HEX, RGB and HSL. Type a value in any of these forms, a CSS color name such as teal or tomato, or pick one with the color picker. Transparent colors keep their alpha, as 8-digit HEX, rgba() or hsla().",
			"The tool also shows the contrast ratio of white and black text on the color, so you can see at a glance whether it passes the WCAG AA or AAA guideline for readable text.",
		},
		Steps: []string{
			"Type or paste a color, or click the swatch to pick one.",
			"Copy the HEX, RGB or HSL value you need.",
			"Check the contrast rows before using the color behind text.",
		},
		FAQ: []faq{
			{"What is the difference between HEX, RGB and HSL?", "They describe the same color in different ways. HEX and RGB give the amount of red, green and blue, HEX in base 16 and RGB in decimal. HSL gives hue (the angle on the color wheel), saturation and lightness, which is easier to adjust by hand."},
			{"What does the 8-digit HEX mean?", "The last two digits are the alpha, or opacity: ff is fully solid and 00 is fully transparent. #16794a80 is the same green at about 50% opacity."},
			{"What contrast ratio do I need for text?", "WCAG AA asks for at least 4.5:1 for normal text and 3:1 for large text. AAA asks for 7:1. The tool labels each ratio for you."},
			{"Is my color sent anywhere?", private},
		},
	},
	"json-ts": {
		About: []string{
			"Paste a sample of JSON, such as an API response, and get TypeScript interfaces you can drop into your code. Every nested object gets its own interface, named after its key.",
			"When an array holds several objects, they are merged into one type: a field that is missing from some of them is marked optional with ?, and a field with different kinds of values becomes a union such as number | string.",
		},
		Steps: []string{
			"Paste your JSON on the left.",
			"Optionally set the root name, such as User or OrderResponse.",
			"Copy the TypeScript on the right.",
		},
		FAQ: []faq{
			{"Why is a field typed as null?", "The sample only had null for that field, so the real type can't be known. Replace null with the type you expect, such as string | null."},
			{"How are arrays typed?", "All items in an array are combined. An array of numbers becomes number[], a mix becomes (number | string)[], and an array of objects becomes one interface with optional fields where items differ. An empty array becomes unknown[]."},
			{"Should I use interface or type?", "Either works for these shapes. Interfaces are used here because they read cleanly and can be extended later."},
			{"Is my JSON uploaded?", private},
		},
	},
	"password": {
		About: []string{
			"Generate strong random passwords right in your browser. They come from the Web Crypto secure random generator, the same kind used for encryption keys, and are never sent anywhere.",
			"Choose the length and which kinds of characters to use. Each password contains at least one of every kind you pick, and you can leave out look-alike characters such as I, l, 1, O and 0.",
		},
		Steps: []string{
			"Drag the slider to set the length. 16 or more is a good choice.",
			"Pick the kinds of characters a site allows.",
			"Copy the password, or click Generate again for a new one.",
		},
		FAQ: []faq{
			{"How long should a password be?", "At least 12 characters, and 16 or more for important accounts. Length adds more strength than symbols do. The strength line shows the bits of randomness: 65 or more is strong, 100 or more is very strong."},
			{"Is it safe to make a password on a website?", "Here, yes. The password is made by your own browser and never leaves your device; nothing is sent to our server or saved. You can even disconnect from the internet after the page loads."},
			{"Why avoid look-alike characters?", "I, l and 1, or O and 0, are easy to confuse when you read a password aloud or type it from paper. Leaving them out costs only a little strength."},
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
		},
		Steps: []string{
			"Choose the base of your number (decimal by default).",
			"Type or paste the number.",
			"Copy the binary, octal, decimal or hex result.",
		},
		FAQ: []faq{
			{"How do I convert hex to decimal?", "Choose Hex (16) and type the number, or type it with 0x in front, such as 0x1F4. The decimal row shows 500."},
			{"How many bits does a number need?", "The binary row shows the bit count. For example, 255 needs 8 bits and 256 needs 9."},
			{"Does it handle negative numbers?", "Yes. A minus sign is kept in every base, so -255 is -ff in hex. Two's complement is not shown."},
			{"Is my input sent anywhere?", private},
		},
	},
	"uuid": {
		About: []string{
			"Generate random version 4 UUIDs, or version 7 UUIDs that start with the current time so they sort in creation order. Make one or up to a thousand at once, in upper case or without hyphens.",
			"Paste any UUID to check its version, and for time-based UUIDs, when it was created.",
		},
		Steps: []string{
			"Choose v4 or v7.",
			"Set how many you need and the format (upper case, hyphens).",
			"Copy the list, or click Generate again for new ones.",
		},
		FAQ: []faq{
			{"Should I use UUID v4 or v7?", "Use v4 when you only need a unique ID. Use v7 for database keys: because it starts with the time, new rows are added in order, which keeps indexes smaller and faster."},
			{"Can two generated UUIDs be the same?", "In practice, no. They come from your browser's secure random generator, and a v4 UUID has 122 random bits, so a repeat is astronomically unlikely."},
			{"Can I get the creation time from a UUID?", "Only from time-based versions such as v1 and v7. Paste one into Inspect a UUID to see its date. A v4 UUID is fully random and holds no time."},
		},
	},
	"base64": {
		About: []string{
			"Base64 turns any text or data into plain letters, digits and a few symbols, so it can travel safely in URLs, JSON, emails and HTTP headers. This tool encodes and decodes it with full UTF-8 support, so emoji and every language work.",
			"URL-safe mode uses - and _ instead of + and / and drops the = padding, the form used inside JWTs.",
		},
		Steps: []string{
			"Choose Encode or Decode.",
			"Paste your text. The result updates as you type.",
			"Turn on URL-safe if the value goes in a URL or token.",
			"Copy the result, or click Swap to reverse it.",
		},
		FAQ: []faq{
			{"Is Base64 encryption?", "No. Base64 only changes how data is written; anyone can decode it. Never use it to hide passwords or secrets."},
			{"Why does my Base64 end with = or ==?", "Base64 works in groups of three bytes. When the data doesn't fill the last group, = signs pad it out. URL-safe Base64 usually leaves them off, and this decoder accepts both."},
			{"Why do I get strange characters after decoding?", "The original data may not have been text, such as an image, or it may have used a different encoding than UTF-8."},
		},
	},
	"url": {
		About: []string{
			"URLs can only carry certain characters, so spaces, &, ? and non-English letters are written as percent codes like %20. Encode a value before putting it in a link, or decode a messy URL to read it.",
			"Paste a full URL to see it split into host, path and every query parameter, already decoded.",
		},
		Steps: []string{
			"Choose Encode or Decode.",
			"Turn on Encode everything for a single value, such as one query parameter.",
			"Turn on + means space when decoding form data.",
			"Read the URL parts below, and copy what you need.",
		},
		FAQ: []faq{
			{"What is the difference between encoding a component and a full URL?", "A full URL keeps characters like : / ? & = because they give the URL its structure. A single component, such as one parameter value, must escape them too, or they would break the URL."},
			{"Why do spaces sometimes become + and sometimes %20?", "HTML forms send spaces as +, while URLs in general use %20. Both mean a space; this decoder handles either when + means space is on."},
			{"Is my URL sent to a server?", private},
		},
	},
	"jwt": {
		About: []string{
			"A JSON Web Token has three parts separated by dots: a header, a payload of claims and a signature. Paste a token to read the header and payload as formatted JSON, with exp, iat and nbf shown as real dates and a clear note if it has expired.",
			"Tokens often carry user details, so this decoder works entirely in your browser.",
		},
		Steps: []string{
			"Paste the token, with or without the word Bearer.",
			"Read the header and payload.",
			"Check the times to see when it was issued and when it expires.",
		},
		FAQ: []faq{
			{"Does this verify the JWT signature?", "No. Verifying needs the secret or public key the token was signed with, and secret keys should never be pasted into a website. Verify signatures in your own backend."},
			{"Is it safe to paste a real token here?", "Decoding happens only on your device and the token is never sent anywhere. Still, treat live tokens like passwords and prefer expired or test ones."},
			{"Can anyone read a JWT?", "Yes. The header and payload are only Base64URL encoded, not encrypted. Never put passwords or secrets in a JWT payload."},
			{"What do exp, iat and nbf mean?", "exp is when the token expires, iat is when it was issued and nbf is the time before which it must not be accepted. All are Unix timestamps in seconds."},
		},
	},
	"hash": {
		About: []string{
			"Get the SHA-1, SHA-256, SHA-384 and SHA-512 hashes of any text at once, updated as you type. Paste a hash you already have, such as a checksum from a download page, and the matching row turns green.",
			"Text is hashed as UTF-8 using your browser's built-in Web Crypto, so the results match command-line tools like sha256sum.",
		},
		Steps: []string{
			"Type or paste the text.",
			"Copy the hash you need.",
			"To check a hash, paste it into Compare with.",
		},
		FAQ: []faq{
			{"Why is there no MD5?", "MD5 is broken: different inputs can be made to give the same hash. Browsers don't include it for that reason. Use SHA-256 instead."},
			{"Can a hash be reversed to get the original text?", "No. A hash is one-way. But short or common text can be guessed by trying many inputs, so plain hashes are not a safe way to store passwords."},
			{"Why doesn't my hash match the one from my terminal?", "Usually a hidden newline: echo adds one at the end. Use echo -n, or check for spaces at the start or end of your text."},
		},
	},
	"regex": {
		About: []string{
			"Write a regular expression and see every match highlighted in your sample text as you type, with each match's position and capture groups listed. Add a replacement to preview the result of a search and replace.",
			"It uses your browser's JavaScript regex engine, so what works here works the same in JavaScript and TypeScript code.",
		},
		Steps: []string{
			"Type the pattern, without the surrounding slashes.",
			"Pick flags: g for all matches, i to ignore case, m for multi-line, s so . matches new lines.",
			"Paste the text to test against.",
			"Optionally type a replacement using $1 or $<name>.",
		},
		FAQ: []faq{
			{"Which regex flavour does this use?", "JavaScript (ECMAScript), the one built into your browser. Most patterns also work in Python, Java and Go, but some features, such as lookbehind and named groups, differ in syntax or support."},
			{"How do I use a capture group in the replacement?", "Write $1 for the first group, $2 for the second, or $<name> for a named group like (?<name>...). $& inserts the whole match."},
			{"Why does my pattern only find one match?", "Turn on the g (global) flag. Without it, a regular expression stops at the first match."},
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
		},
	},
	"words": {
		About: []string{
			"Count words, characters with and without spaces, sentences, paragraphs and lines as you type, and see roughly how long the text takes to read or say out loud. The most used words are listed too, which helps you spot repetition.",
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
			{"Is my document saved?", "Only in this browser tab, so it survives a page refresh. It is never uploaded."},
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
			{"Is my text uploaded when I compare?", "No. The comparison runs in your browser. Share links keep both texts inside the link itself, so nothing is stored on our server."},
			{"Can I compare two files?", "Yes. Click the file icon above either side or drop a file onto it. Syntax colours are picked from the file name."},
			{"How do I ignore dates, IDs or whitespace?", "Turn on Ignore whitespace or Ignore case, or type text or a regular expression into Ignore text. Matching parts are treated as equal."},
			{"Can I get the result as a patch file?", "Yes. Copy diff copies a unified diff, the same format git diff produces."},
		},
	},
}
