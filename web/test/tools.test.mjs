// Run: node web/test/tools.test.mjs
import assert from 'node:assert/strict';
import { jsonFormat, b64encode, b64decode, urlEncode, urlDecode, urlParts, jwtDecode, parseTime, relative , cssFormat as cssF55, cssMinify as cssM55, htmlFormat as htmlF55, htmlMinify as htmlM55, htmlToJsx as h2j55, svgOptimize as svgO55, svgDataUri as svgU55, cssGradient as grad55, cssShadow as shad55, gitignoreBuild as gi55, base32Decode as b32d55, base32Encode as b32e55, hotp as hotp55, otpauthParse as otpP55, otpauthUri as otpU55, aesEncrypt as aesE55, aesDecrypt as aesD55 } from '../js/toolcore.js';
import { jsFormat as jsF56, jsMinify as jsM56, loremIpsum as lor56, slugify as slug56, metaTags as mt56, cspCheck as csp56, dockerRunToCompose as dk56, bezierParse as bz56, icoPack as ico56, zipStore as zip56, TEXT_CODES as tc56, textDecode as td56, harParse as hp56, harSecrets as hs56, harRedact as hr56, basicAuth as ba56, basicAuthRead as bar56, headersParse as hh56, paletteBuild as pb56 } from '../js/toolcore.js';

// JSON
assert.equal(jsonFormat('{"b":1,"a":[1,2]}').out, '{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}');
assert.equal(jsonFormat('{"b":1,"a":{"d":1,"c":2}}', { sort: true, minify: true }).out, '{"a":{"c":2,"d":1},"b":1}');
assert.equal(jsonFormat('[1]', { indent: 'tab' }).out, '[\n\t1\n]');
let e = jsonFormat('{\n  "a": 1,\n  "b": 2,\n}');
assert.ok(e.error && e.line === 4 && e.col === 1, JSON.stringify(e));
e = jsonFormat('{"a":');
assert.ok(e.error && e.line === 1, JSON.stringify(e));

// Base64
assert.equal(b64encode('héllo 👋'), 'aMOpbGxvIPCfkYs=');
assert.equal(b64encode('héllo 👋', true), 'aMOpbGxvIPCfkYs');
assert.equal(b64decode('aMOpbGxvIPCfkYs'), 'héllo 👋');
assert.equal(b64decode(' aMOp\nbGxv '), 'héllo');
assert.throws(() => b64decode('ab$c'), /not Base64/);
assert.throws(() => b64decode('abcde'), /cut short/);
assert.throws(() => b64decode('/w=='), /not text/);
assert.equal(b64decode(b64encode('x'.repeat(100000))).length, 100000);

// URL
assert.equal(urlEncode('a b&c=d/é'), 'a%20b%26c%3Dd%2F%C3%A9');
assert.equal(urlEncode('https://x.com/a b?q=1&r=é', false), 'https://x.com/a%20b?q=1&r=%C3%A9');
assert.equal(urlDecode('a+b%20c'), 'a+b c');
assert.equal(urlDecode('a+b%20c', true), 'a b c');
assert.throws(() => urlDecode('100%'), /broken %/);
const p = urlParts('https://devshire.in:8080/a%20b?q=hello%20world&q=2&x#top');
assert.deepEqual([p.protocol, p.host, p.path, p.hash], ['https', 'devshire.in:8080', '/a b', 'top']);
assert.deepEqual(p.params, [['q', 'hello world'], ['q', '2'], ['x', '']]);
assert.equal(urlParts('just text'), null);
{ // 4.13: encode styles, layers, IDN hosts, rebuilt query
  const T = await import('../js/toolcore.js');
  const { domainToUnicode } = await import('node:url');
  const v = "it's (a) b*!~";
  assert.equal(T.urlEncode(v, 'strict'), 'it%27s%20%28a%29%20b%2A%21~');
  assert.equal(T.urlEncode(v, 'form'), 'it%27s+%28a%29+b*%21%7E');
  assert.equal(T.urlEncode(v, true), T.urlEncode(v, 'component'));
  for (const st of ['component', 'strict']) assert.equal(T.urlDecode(T.urlEncode(v + 'é/?&=', st)), v + 'é/?&=');
  assert.equal(T.urlDecode(T.urlEncode(v + ' é', 'form'), true), v + ' é');
  assert.equal(T.urlLayers('a%2520b'), 2); assert.equal(T.urlLayers('a%20b'), 1); assert.equal(T.urlLayers('a b'), 0); assert.equal(T.urlLayers('100%'), 0);
  for (const host of ['xn--mnchen-3ya.de', 'xn--80ak6aa92e.com', 'xn--fsqu00a.xn--3lr804guic', 'xn--n3h.net', 'xn--ls8h.la', 'example.com', 'xn--zz.bad']) {
    if (host !== 'xn--zz.bad') assert.equal(T.hostUnicode(host), domainToUnicode(host), host);
  }
  assert.equal(T.hostUnicode('xn--zz.bad'), 'xn--zz.bad'); // undecodable labels stay as they are
  assert.match(T.hostLookalike('аррӏе.com'), /Cyrillic letters that look Latin. It reads like apple\.com,/);
  assert.match(T.hostLookalike('pаypal.com'), /mixes Latin and Cyrillic letters. It reads like paypal\.com,/);
  assert.match(T.hostLookalike('gοοgle.com'), /Latin and Greek/);
  assert.equal(T.hostLookalike('münchen.de'), '');
  assert.equal(T.hostLookalike('例子.com'), '');
  const q = urlParts('https://xn--80ak6aa92e.com:8443/x');
  assert.equal(q.hostUnicode, 'аррӏе.com:8443'); assert.equal(q.host, 'xn--80ak6aa92e.com:8443'); assert.ok(q.lookalike);
  assert.equal(urlParts('https://example.com').hostUnicode, '');
  assert.equal(T.urlWithParams('https://x.io/p?a=1#h', [['q', 'red shoes&co'], ['flag', ''], ['', '']]), 'https://x.io/p?q=red%20shoes%26co&flag#h');
  assert.equal(T.urlWithParams('https://x.io/p?a=1', []), 'https://x.io/p');
}

// JWT
const tok = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const j = jwtDecode('Bearer ' + tok);
assert.equal(j.header.alg, 'HS256');
assert.equal(j.payload.iat, 1516239022);
assert.equal(j.signature.length, 43);
assert.throws(() => jwtDecode('abc'), /three parts/);
assert.throws(() => jwtDecode('e30.!!!.x'), /payload is not valid Base64/);
assert.throws(() => jwtDecode('e30.bm90IGpzb24.x'), /payload is not valid JSON/);

// Time
assert.equal(parseTime('1516239022').date.toISOString(), '2018-01-18T01:30:22.000Z');
assert.equal(parseTime('1516239022000').unit, 'milliseconds');
assert.equal(parseTime('1516239022000000').date.getTime(), 1516239022000);
assert.equal(parseTime('2026-11-27T14:30:00Z').date.getTime(), Date.UTC(2026, 10, 27, 14, 30));
assert.ok(parseTime('2026-11-27 14:30'));
assert.equal(parseTime('nope'), null);
assert.equal(relative(new Date(0), 3 * 86400000), '3 days ago');
assert.equal(relative(new Date(7200000), 0), 'in 2 hours');

console.log('tools ok');

// 4.5.0
const { regexRun, splitWords, convertCase, textStats, mdToHtml, hashText, uuid7, uuidInfo } = await import('../js/toolcore.js');
let r = regexRun('(\\d+)-(?<w>[a-z]+)', 'g', 'a 12-ab 3-c', '[$<w>]');
assert.equal(r.matches.length, 2);
assert.deepEqual([r.matches[0].index, r.matches[0].text, r.matches[0].groups[0], r.matches[1].named.w], [2, '12-ab', '12', 'c']);
assert.equal(r.replaced, 'a [ab] [c]');
assert.equal(regexRun('a', '', 'aaa').matches.length, 1);
assert.equal(regexRun('x*', 'g', 'abc').matches.length, 4);
assert.ok(regexRun('(', 'g', 'x').error);
assert.equal(regexRun('a', 'g', 'a'.repeat(5000)).capped, true);
{ // 4.13: explanation, other languages, paste, tests, links
  const { regexExplain, regexPort, regexCode, regexPaste, packLink, unpackLink } = await import('../js/toolcore.js');
  const ex = regexExplain('^(?<user>\\w+)@(\\w+)\\.com$', '');
  assert.deepEqual(ex.map((x) => [x.depth, x.src]), [[0, '^'], [0, '(?<user>'], [1, '\\w+'], [0, '@'], [0, '('], [1, '\\w+'], [0, '.com'], [0, '$']]);
  assert.match(ex[1].text, /named "user"/);
  const port = regexPort('(?<=a)\\d+(?<n>x)\\k<n>', 'u');
  assert.ok(port.Go.some((t) => /no lookbehind/.test(t)) && port.Go.some((t) => /no backreferences/.test(t)));
  assert.ok(port.Python.some((t) => /\(\?P<name>/.test(t)));
  assert.deepEqual(regexPort('abc', '').Java, []);
  const code = regexCode('a/"b\\d', 'gi');
  assert.equal(code.JavaScript, '/a\\/"b\\d/gi');
  assert.equal(code.Go, 'regexp.MustCompile(`(?i)a/"b\\d`)');
  assert.equal(code['.NET'], 'new Regex(@"a/""b\\d", RegexOptions.IgnoreCase)');
  assert.equal(new RegExp(JSON.parse(code.Java.slice(16, code.Java.indexOf(', Pattern')))).source, 'a\\/"b\\d');
  assert.deepEqual(regexPaste('/a\\/b/gi'), { pattern: 'a\\/b', flags: 'gi', from: 'a JavaScript regex literal' });
  assert.equal(regexPaste('"\\\\d+"').pattern, '\\d+');
  assert.equal(regexPaste('"[^"]*"'), null);
  assert.deepEqual(regexRun('^\\d+$', '', '', null, 1000, { yes: ['12', 'x'], no: ['a', '3'] }).tests, { yes: [true, false], no: [false, true] });
  const st = { p: 'ü+', f: 'gu', t: 'x'.repeat(3000), y: 'üü' };
  const z = await packLink(st);
  assert.ok(z.length < 200 && /^[\w-]+$/.test(z));
  assert.deepEqual(await unpackLink(z), st);
}
assert.deepEqual(splitWords('HTTPServer_userID-name value'), ['HTTP', 'Server', 'user', 'ID', 'name', 'value']);
assert.equal(convertCase('hello world\nuser_id', 'camel'), 'helloWorld\nuserId');
assert.equal(convertCase('helloWorld', 'constant'), 'HELLO_WORLD');
assert.equal(convertCase('my-var', 'title'), 'My Var'); // a code name alone on a line still splits
// Prose keeps punctuation, acronyms and words like iPhone; title case keeps small words lower case
const prose = "Don't stop, the war of the worlds! iPhone and NASA.";
assert.equal(convertCase(prose, 'title'), "Don't Stop, the War of the Worlds! iPhone and NASA.");
assert.equal(convertCase(prose, 'sentence'), "Don't stop, the war of the worlds! iPhone and NASA.");
assert.equal(convertCase(prose, 'upper'), "DON'T STOP, THE WAR OF THE WORLDS! IPHONE AND NASA.");
assert.equal(convertCase('a tale of two cities: the end of an era', 'title'), 'A Tale of Two Cities: The End of an Era');
assert.equal(convertCase('what is it? i think so. THE END', 'sentence'), 'What is it? I think so. THE END');
assert.equal(convertCase('THE QUICK FOX. JUMPS', 'sentence'), 'The quick fox. Jumps');
assert.equal(convertCase('user_id\nHTTPServerError', 'title'), 'User Id\nHttp Server Error');
assert.equal(convertCase("don't stop", 'camel'), 'dontStop');
const st = textStats("Hello world. It's a test!\n\nSecond para here");
assert.deepEqual([st.words, st.sentences, st.paragraphs, st.lines], [8, 3, 2, 3]);
assert.equal(textStats('').words, 0);
// Graphemes, CJK words, abbreviations, bytes
const emo = textStats('👨‍👩‍👧 🇮🇳 héllo');
assert.deepEqual([emo.chars, emo.noSpaces, emo.words, emo.bytes], [9, 7, 1, 34]);
assert.ok(textStats('我爱北京天安门').words >= 3);
assert.equal(textStats('Dr. Smith paid $3.50 for it, e.g. a pen. Then he left.').sentences, 2);
assert.equal(textStats('A well-known well-known word').words, 4);
assert.equal(textStats('A well-known well-known word').unique, 3);
assert.equal(mdToHtml('# Hi *there*'), '<h1 id="hi-there">Hi <em>there</em></h1>');
assert.equal(mdToHtml('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
assert.equal(mdToHtml('[x](javascript:alert(1))').includes('href'), false);
assert.ok(mdToHtml('[x](https://a.com/?a=1&b=2)').includes('href="https://a.com/?a=1&amp;b=2"'));
assert.equal(mdToHtml('[x](" onmouseover=alert(1))').includes('onmouseover="'), false);
assert.equal(mdToHtml('- a\n- [x] **b**'), '<ul><li>a</li><li><input type="checkbox" disabled checked> <strong>b</strong></li></ul>');
assert.equal(mdToHtml('```js\nif (a<b) {}\n```'), '<pre><code class="lang-js">if (a&lt;b) {}</code></pre>');
assert.equal(mdToHtml('`*x*` and snake_case_name'), '<p><code>*x*</code> and snake_case_name</p>');
assert.ok(mdToHtml('| a | b |\n|---|---|\n| 1 | 2 |').includes('<th>a</th>'));
assert.ok(mdToHtml('> quote <b>').startsWith('<blockquote><p>quote &lt;b&gt;'));
assert.equal(mdToHtml('- a\n  - b\n- c\n\n1. x'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>\n<ol><li>x</li></ol>');
assert.ok(mdToHtml('> [!NOTE]\n> hi').startsWith('<div class="md-alert md-note"><p class="md-alert-title">Note</p><p>hi</p>'));
assert.ok(mdToHtml('a[^1]\n\n[^1]: n').includes('<li id="fn-1">n '));
assert.ok(mdToHtml('|a|b|\n|:-:|--:|\n|1|2|').includes('<td align="right">2</td>'));
assert.ok(mdToHtml('go https://a.com/x_y_z.').includes('href="https://a.com/x_y_z"'));
assert.equal(mdToHtml('one\ntwo  \nthree'), '<p>one\ntwo<br>\nthree</p>');
assert.equal(mdToHtml('# A\n# A'), '<h1 id="a">A</h1>\n<h1 id="a-1">A</h1>');
assert.equal(await hashText('abc', 'SHA-256'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
const u = uuid7(1764253800000);
assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
assert.equal(uuidInfo(u).date.getTime(), 1764253800000);
assert.equal(uuidInfo(crypto.randomUUID()).version, 4);
assert.equal(uuidInfo('c232ab00-9414-11ec-b3c8-9e6bdeced846').date.toISOString(), '2022-02-22T19:22:22.000Z');
assert.equal(uuidInfo('nope'), null);
console.log('tools 4.5 ok');
assert.equal(regexRun('(', 'g', 'x').error, 'Unterminated group');

// 4.8.0
const { jsonParse, jsonDiff, cronParse, cronNext, jsonToCsv, csvToJson, csvRows } = await import('../js/toolcore.js');
const A = jsonParse('{"b":1,"a":{"x":[1,2,3],"y":"s"},"gone":true,"odd key":1}').value;
const B = jsonParse('{"a":{"y":"t","x":[1,2]},"b":1.0,"new":null,"odd key":2}').value;
assert.deepEqual(jsonDiff(A, B).map((d) => `${d.op} ${d.path}`), ['removed .a.x[2]', 'changed .a.y', 'removed .gone', 'changed .["odd key"]', 'added .new']);
assert.deepEqual(jsonDiff({ a: 1 }, { a: 1 }), []);
assert.deepEqual(jsonDiff([1], { 0: 1 }).map((d) => d.path), ['.']);
assert.deepEqual(jsonDiff([1], [1, 2]).map((d) => d.path), ['.[1]']);
assert.equal(jsonDiff(Array(5000).fill(0), Array(5000).fill(1)).length, 1000);
let c = cronParse('*/15 9-17 * * MON-FRI');
assert.equal(c.text, 'Every 15 minutes past every hour from 9 through 17 on Monday through Friday.');
const iso = (r) => r.map((x) => x.date.toISOString());
assert.deepEqual(iso(cronNext(c, Date.UTC(2026, 11, 4, 17, 50), 2, 'UTC')), ['2026-12-07T09:00:00.000Z', '2026-12-07T09:15:00.000Z']);
c = cronParse('0 9 1 * MON'); // both day fields set: either matches
assert.equal(iso(cronNext(c, Date.UTC(2026, 11, 1, 10), 1, 'UTC'))[0], '2026-12-07T09:00:00.000Z');
assert.equal(cronParse('@daily /bin/backup --all').command, '/bin/backup --all');
assert.equal(cronParse('0 8,18 * * 7').text, 'At 08:00 and 18:00 on Sunday.');
assert.deepEqual(cronNext(cronParse('0 0 30 2 *'), 0, 1, 'UTC'), []);
assert.throws(() => cronParse('60 * * * *'), /0–59/);
assert.throws(() => cronParse('0 */5 * * * *', 'unix'), /Quartz/);
let v = jsonToCsv('{"data":[{"id":1,"user":{"name":"A, B"},"tags":["x"]},{"id":2,"note":"say \\"hi\\"\\nbye"}]}');
assert.equal(v.out, 'id,user.name,tags,note\n1,"A, B","[""x""]",\n2,,,"say ""hi""\nbye"');
assert.equal(v.from, 'data');
assert.equal(jsonToCsv('[1,2]', ';').out, 'value\n1\n2');
assert.equal(jsonToCsv('[{"__proto__":1}]').out, '__proto__\n1');
assert.deepEqual(csvRows('a,"b ""q"", c"\r\n\r\n1,"x\ny"\n', ','), [['a', 'b "q", c'], ['1', 'x\ny']]);
assert.deepEqual(csvRows('a,""', ','), [['a', '']]);
assert.throws(() => csvRows('a\n"b', ','), /line 2/);
v = csvToJson('id;zip;ok;big;name;name\n1;007;true;12345678901234567890;A\n2;1.5;false;3;B;C;extra\n');
assert.equal(v.delim, ';');
assert.deepEqual(JSON.parse(v.out), [{ id: 1, zip: '007', ok: true, big: '12345678901234567890', name: 'A', 'name 2': '', 'column 7': '' }, { id: 2, zip: 1.5, ok: false, big: 3, name: 'B', 'name 2': 'C', 'column 7': 'extra' }]);
assert.deepEqual(JSON.parse(csvToJson('a\n1', { types: false }).out), [{ a: '1' }]);
assert.match(csvToJson('[{"a":1}]').error, /This is JSON/); // JSON on the CSV side
assert.match(csvToJson(' {"order": {"id": 1}}').error, /This is JSON/);
assert.deepEqual(JSON.parse(csvToJson('[tag],n\n{x},1').out), [{ '[tag]': '{x}', n: 1 }]); // CSV that starts with [ still reads as CSV
console.log('tools 4.8 ok');

// 4.9: cURL, SQL, paste detection
{
  const { shellWords, parseCurl, CURL_LANGS, sqlFormat, detectPaste } = await import('../js/toolcore.js');
  assert.deepEqual(shellWords(`a 'b c' "d \\"e\\" $x" $'f\\ng\\x41' h\\ i \\\n j`), ['a', 'b c', 'd "e" $x', 'f\ngA', 'h i', 'j']);
  assert.throws(() => shellWords("a 'b"), /never closed/);
  let r = parseCurl(`curl -sSL -XPOST 'example.com/a' -H 'X-A: 1' -H 'Empty;' -d a=1 --data-urlencode 'b=x y' -u bob:p:w -k`);
  assert.equal(r.url, 'http://example.com/a');
  assert.equal(r.method, 'POST');
  assert.equal(r.body, 'a=1&b=x%20y');
  assert.deepEqual(r.headers, [['X-A', '1'], ['Content-Type', 'application/x-www-form-urlencoded']]);
  assert.equal(r.user, 'bob:p:w');
  assert.ok(r.insecure);
  r = parseCurl('curl -G https://x.io/s?q=1 -d page=2');
  assert.equal(r.url, 'https://x.io/s?q=1&page=2');
  assert.equal(r.method, 'GET');
  assert.equal(r.body, null);
  r = parseCurl(`curl https://x.io --json '{"a":true}'`);
  assert.equal(r.method, 'POST');
  assert.match(CURL_LANGS.python[1](r), /json_data = \{\n {4}"a": True,\n\}/);
  assert.match(CURL_LANGS.javascript[1](r), /body: JSON\.stringify\(\{/);
  assert.match(CURL_LANGS.go[1](r), /strings\.NewReader\(`\{"a":true\}`\)/);
  assert.match(CURL_LANGS.python[1](parseCurl('curl -u bob:p:w https://x.io')), /auth=\("bob", "p:w"\)/);
  assert.match(CURL_LANGS.python[1](parseCurl('curl -X PURGE https://x.io')), /requests\.request\("PURGE", url\)/);
  assert.throws(() => parseCurl('wget x'), /starts with curl/);
  assert.throws(() => parseCurl('curl -H'), /needs a value/);
  assert.throws(() => parseCurl('curl -s'), /No URL/);
  assert.match(parseCurl('curl x.io -d @body.json').notes[0], /body\.json/);
  {
    const { parseRequest, redactReq } = await import('../js/toolcore.js');
    // PowerShell, as Chrome copies it: backtick continuations, a session with a UserAgent, a cookie, a header table
    const ps = parseRequest("$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession\n$session.UserAgent = \"Bot/1\"\n$session.Cookies.Add((New-Object System.Net.Cookie(\"sid\", \"9\", \"/\", \"x.io\")))\nInvoke-WebRequest -UseBasicParsing -Uri \"https://x.io/a\" `\n-Method POST `\n-WebSession $session `\n-Headers @{\n\"X-A\"=\"1\"\n  \"accept\"=\"*/*\"\n} `\n-ContentType \"application/json\" `\n-Body \"{`\"a`\":1}\" -TimeoutSec 5");
    assert.equal(ps.from, 'PowerShell');
    assert.equal(ps.method, 'POST');
    assert.equal(ps.url, 'https://x.io/a');
    assert.equal(ps.body, '{"a":1}');
    assert.equal(ps.timeout, 5);
    const hs = Object.fromEntries(ps.headers.map(([k, v]) => [k.toLowerCase(), v]));
    assert.equal(hs['user-agent'], 'Bot/1'); assert.equal(hs.cookie, 'sid=9'); assert.equal(hs['x-a'], '1'); assert.equal(hs['content-type'], 'application/json');
    // fetch, as Chrome copies it: pseudo headers dropped, referrer becomes a header, never eval'd
    const f = parseRequest('fetch("https://x.io/b", {\n  "headers": {"accept": "*/*", ":authority": "x.io", "x-t": "2"},\n  "referrer": "https://x.io/",\n  "body": "q=1",\n  "method": "PUT",\n  "credentials": "include"\n});');
    assert.equal(f.from, 'fetch'); assert.equal(f.method, 'PUT'); assert.equal(f.body, 'q=1');
    assert.deepEqual(f.headers.map(([k]) => k.toLowerCase()).sort(), ['accept', 'referer', 'x-t']);
    assert.ok(f.notes.some((n) => /cookie/i.test(n)));
    assert.throws(() => parseRequest('fetch(alert(1))'));
    // -u loses to an explicit Authorization header, as in curl (else PowerShell gets a duplicate key)
    const both = parseRequest("curl https://x.io -u a:b -H 'Authorization: Bearer t'");
    assert.equal(both.user, ''); assert.doesNotThrow(() => CURL_LANGS.powershell[1](both));
    // timeouts and -L reach every target
    const t = parseRequest("curl -L -m 10 --connect-timeout 2.5 https://x.io");
    assert.match(CURL_LANGS.javascript[1](t), /AbortSignal\.timeout\(10000\)/);
    assert.match(CURL_LANGS.python[1](t), /timeout=\(2\.5, 10\)/);
    assert.match(CURL_LANGS.httpx[1](t), /follow_redirects=True/);
    assert.match(CURL_LANGS.go[1](t), /Timeout: 10 \* time\.Second/);
    assert.match(CURL_LANGS.php[1](t), /CURLOPT_FOLLOWLOCATION => true/);
    assert.match(CURL_LANGS.java[1](t), /Redirect\.NORMAL/);
    assert.match(CURL_LANGS.csharp[1](t), /TimeSpan\.FromSeconds\(10\)/);
    assert.match(CURL_LANGS.rust[1](t), /connect_timeout\(Duration::from_millis\(2500\)\)/);
    assert.match(CURL_LANGS.powershell[1](t), /-TimeoutSec 10/);
    assert.match(CURL_LANGS.curl[1](t), /-L \\\n {2}-m 10 \\\n {2}--connect-timeout 2\.5/);
    assert.throws(() => parseRequest('curl -m abc https://x.io'));
    // every target runs on a busy request without throwing, and its output carries the URL
    const busy = parseRequest(`curl 'https://x.io/o?api_key=k1&n=2' -H 'Authorization: Bearer abc.def' -H 'Cookie: s=1; t=2' -H 'Content-Type: application/json' -d '{"user":"a","password":"p","n":1}' -u bob:pw -F 'f=@a.txt' -k --compressed`);
    for (const [k, [, gen]] of Object.entries(CURL_LANGS)) assert.match(gen(busy), /x\.io\/o/, k);
    // Hide secrets: names listed, values gone, harmless values kept
    const red = redactReq(parseRequest(`curl 'https://x.io/o?api_key=k1&n=2' -H 'Authorization: Bearer abc.def' -H 'Cookie: s=1; t=2' -H 'X-Api-Key: zz' -H 'Content-Type: application/json' -d '{"user":"a","password":"p","n":1}' -u bob:pw`));
    const code = CURL_LANGS.curl[1](red.req);
    for (const secret of ['k1', 'abc.def', 's=1', 'zz', '"p"', 'bob:pw']) assert.ok(!code.includes(secret), secret);
    for (const keep of ['n=2', 'Bearer [hidden]', '"user":"a"']) assert.ok(code.includes(keep), keep);
    assert.deepEqual(red.hidden.sort(), ['Authorization', 'Cookie', 'X-Api-Key', 'api_key', 'password']);
    assert.equal(redactReq(parseRequest('curl -u bob:pw https://x.io')).req.user, 'bob:[hidden]');
    assert.equal(detectPaste('fetch("https://x.io")')?.slug, 'curl');
    assert.equal(detectPaste('Invoke-WebRequest -Uri "https://x.io"')?.slug, 'curl');
    assert.equal(detectPaste('fetch the dog')?.slug ?? null, null);
  }

  assert.equal(sqlFormat("select a, count(*) from t where x = 'a, b' and y between 1 and 2 group by a"),
    "SELECT\n  a,\n  COUNT(*)\nFROM\n  t\nWHERE\n  x = 'a, b'\n  AND y BETWEEN 1 AND 2\nGROUP BY\n  a");
  assert.equal(sqlFormat('select * from a where id in (select id from b)'), 'SELECT\n  *\nFROM\n  a\nWHERE\n  id IN (\n    SELECT\n      id\n    FROM\n      b\n  )');
  assert.equal(sqlFormat('SELECT a FROM t LEFT OUTER JOIN u ON u.id = t.id', { kw: 'lower', indent: 4 }), 'select\n    a\nfrom\n    t\n    left outer join u on u.id = t.id');
  assert.equal(sqlFormat('select a,\n  b -- note\nfrom t', { minify: true }), 'SELECT a, b /* note */ FROM t');
  assert.equal(sqlFormat('insert into t (a, b) values (1, -2)'), 'INSERT INTO\n  t (a, b)\nVALUES\n  (1, -2)');
  assert.equal(sqlFormat('select x::int, :id from "Select"'), 'SELECT\n  x::int,\n  :id\nFROM\n  "Select"');
  {
    const { sqlTokens, sqlCheck, SQL_DIALECTS } = await import('../js/toolcore.js');
    // CASE: WHEN/ELSE on their own lines, END under CASE; AND inside CASE stays put
    assert.equal(sqlFormat("select case when a = 1 and b then 'x' else 'y' end as k, sum(case when p then 1 end) n from t"),
      "SELECT\n  CASE\n    WHEN a = 1 AND b THEN 'x'\n    ELSE 'y'\n  END AS k,\n  SUM(CASE\n    WHEN p THEN 1\n  END) n\nFROM\n  t");
    // CREATE TABLE: one column per line; type commas, CHECK and ON DELETE SET NULL stay inside
    assert.equal(sqlFormat('create table t (id int primary key, p numeric(10,2), u int references u(id) on delete set null, check (p > 0 and p < 9));'),
      'CREATE TABLE t (\n  id int PRIMARY KEY,\n  p numeric(10, 2),\n  u int REFERENCES u(id) ON DELETE SET NULL,\n  CHECK (p > 0 AND p < 9)\n);');
    // dialects: T-SQL [names], #temp and GO; MySQL # comments and \' strings; Postgres $$ bodies kept as typed
    assert.equal(sqlFormat('select [from] from #t\ngo\nselect 1', { dialect: 'tsql' }), 'SELECT\n  [from]\nFROM\n  #t\nGO\n\nSELECT\n  1');
    assert.equal(sqlFormat("select a # x, y\n, 'it\\'s, ok' from t", { dialect: 'mysql' }), "SELECT\n  a, # x, y\n  'it\\'s, ok'\nFROM\n  t");
    assert.ok(sqlFormat('create function f() returns int as $$ begin\n  return 1;  -- keep, select\nend $$ language plpgsql', { dialect: 'postgres' }).includes('$$ begin\n  return 1;  -- keep, select\nend $$'));
    // stored procedures and DELIMITER blocks pass through unchanged
    const proc = 'CREATE PROCEDURE p AS BEGIN select a,b from t; IF 1=1 BEGIN select 2; END; END;';
    assert.equal(sqlFormat(proc + ' select 3', { dialect: 'tsql' }), proc + '\n\nSELECT\n  3');
    const block = 'DELIMITER //\nCREATE PROCEDURE p() BEGIN select a,b from t; END //\nDELIMITER ;';
    assert.equal(sqlFormat(`select 1;\n${block}\nselect 2`, { dialect: 'mysql' }), `SELECT\n  1;\n\n${block}\n\nSELECT\n  2`);
    // Strip comments keeps optimizer hints; minify never glues "- -1" into a comment
    assert.equal(sqlFormat('select /*+ index(t) */ a -- note\nfrom t /* x */', { strip: true, minify: true }), 'SELECT /*+ index(t) */ a FROM t');
    assert.ok(!sqlFormat('select - -1, 2 / *x', { minify: true }).match(/--|\/\*/));
    assert.equal(sqlFormat('select a from t\ngo\nselect b', { dialect: 'tsql', minify: true }), 'SELECT a FROM t\nGO\nSELECT b');
    // round trip: in every dialect formatting only changes spaces, line breaks and keyword case
    const samples = ["select a.\"Mixed Name\", 'It''s', `b`, x::int, $1, :p, -1, a->>'k' from t where a between 1 and 2 or b like 'x%' -- c\n, z",
      "with r as (select 1 n union all select n + 1 from r where n < 5) select n, case n when 1 then 'one' else 'many' end from r order by n desc limit 3",
      "insert into t (a, b) values (1, 'x'), (2, 'y') on conflict (a) do update set b = excluded.b returning *; update t set a = a + 1 where b in (select b from u)",
      "create table x (a int not null default 0, b text, primary key (a)); select [a], #b, @c from [x] -- tail", "select v:a.b, $$ q $$ from t qualify rank() over (order by a) = 1"];
    const norm = (q, d) => { const ts = sqlTokens(q, d).map((x) => x.t); const isC = (t) => /^(--|\/\*|#|\/\/)/.test(t) && !(d === 'tsql' && t[0] === '#') && !(d !== 'mysql' && d !== 'bigquery' && t[0] === '#') && !(d !== 'snowflake' && t.startsWith('//'));
      return [ts.filter((t) => !isC(t)).map((t) => (/^\w+$/.test(t) ? t.toLowerCase() : t)).join(' '), ts.filter(isC).sort().join('\n')]; };
    for (const d of Object.keys(SQL_DIALECTS)) for (const q of samples) for (const kw of ['upper', 'lower']) assert.deepEqual(norm(sqlFormat(q, { dialect: d, kw }), d), norm(q, d), `${d}: ${q}`);
    // error hints: where the query breaks, by line and column
    assert.deepEqual(sqlCheck("select (a\nfrom t where x = 'abc"), [{ line: 1, col: 8, msg: 'this ( is never closed.' }, { line: 2, col: 18, msg: 'this string is never closed.' }]);
    assert.deepEqual(sqlCheck('select a) from t').map((x) => x.msg), ['this ) has no matching (.']);
    assert.deepEqual(sqlCheck('select case when a then 1 from t').map((x) => x.msg), ['this CASE has no END.']);
    assert.deepEqual(sqlCheck('select [a from t', 'tsql').map((x) => x.msg), ['this [name is never closed with ].']);
    assert.deepEqual(sqlCheck("select 'it\\'s' from t", 'mysql'), []);
    assert.equal(sqlCheck("select 'it\\'s' from t").length, 1);  // standard SQL has no backslash escapes
    assert.deepEqual(sqlCheck('select $$ x', 'postgres').map((x) => x.msg), ['this $$ block is never closed with $$.']);
    assert.deepEqual(sqlCheck("select a, 'x', [b] from t where (c = 1)", 'tsql'), []);
  }

  const slug = (t) => detectPaste(t)?.slug ?? null;
  assert.equal(slug('curl https://x.io'), 'curl');
  assert.equal(slug('Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig'), 'jwt');
  assert.equal(slug(' {"a": [1]} '), 'json');
  assert.equal(slug('{not json'), null);
  assert.equal(slug('SELECT id FROM users'), 'sql');
  assert.equal(slug('1764253800000'), 'timestamp');
  assert.equal(slug('12345'), null);
  assert.equal(slug('0 9 * * 1-5'), 'cron');
  assert.equal(slug('https://x.io/?q=a%20b'), 'url');
  assert.equal(slug('just some words'), null);
  console.log('tools 4.9 ok');
}

// 4.9.1: big numbers stay exact, a BOM is fine, Windows "Copy as cURL (cmd)", fewer SQL false alarms.
{
  const T = await import('../js/toolcore.js');
  assert.equal(T.jsonFormat('\uFEFF{"id":12345678901234567890,"n":-98765432109876543210,"f":1.5}', { minify: true }).out, '{"id":12345678901234567890,"n":-98765432109876543210,"f":1.5}');
  assert.equal(T.jsonDiff(T.jsonParse('{"id":12345678901234567890}').value, T.jsonParse('{"id":12345678901234567891}').value).length, 1);
  assert.equal(T.jsonToCsv('[{"id":12345678901234567890}]').out, 'id\n12345678901234567890');
  const big = T.parseCurl(`curl x.com --json '{"id":12345678901234567890}'`);
  assert.match(T.CURL_LANGS.python[1](big), /"id": 12345678901234567890,/);
  assert.match(T.CURL_LANGS.javascript[1](big), /body: "\{\\"id\\":12345678901234567890\}"/); // raw text: JS would round it
  // Chrome's own Windows escaper, to build a real (cmd) sample.
  const win = (s) => '^"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[^a-zA-Z0-9\s_\-:=+~'/.',?;()*`&]/g, '^$&').replace(/%(?=[a-zA-Z0-9_])/g, '%^').replace(/\r?\n/g, '^\n\n') + '^"';
  const body = '{"q":"50% off & <more>","path":"C:\\\\tmp"}\nline 2';
  const r = T.parseCurl(`curl ${win('https://x.com/a?b=1&c=%20d')} ^\n  -H ${win('cookie: a=1; b="2"')} ^\n  --data-raw ${win(body)} ^\n  --compressed`);
  assert.equal(r.url, 'https://x.com/a?b=1&c=%20d');
  assert.deepEqual(r.headers[0], ['cookie', 'a=1; b="2"']);
  assert.equal(r.body, body);
  assert.equal(T.parseCurl(`curl 'https://x.com' -d 'a^b'`).body, 'a^b'); // bash: ^ is plain text
  const slug = (s) => T.detectPaste(s)?.slug ?? null;
  for (const s of ['select a from t', 'insert into t values (1)', 'update t set a=1', 'delete from t', 'with x as (select 1) select * from x', 'create table t (a int)']) assert.equal(slug(s), 'sql', s);
  for (const s of ['with a friend we went', 'delete this later', 'select the best one', 'create a new account']) assert.equal(slug(s), null, s);
  console.log('tools 4.9.1 ok');
}

// 4.11: password, colour, JSON to TypeScript, number bases
{
  const T = await import('../js/toolcore.js');
  // Password: right length, only chosen sets, at least one of each, look-alikes removed.
  for (let i = 0; i < 200; i++) {
    const p = T.password({ length: 12, sets: ['lower', 'digits', 'symbols'], plain: true });
    assert.equal(p.length, 12);
    assert.ok(/[a-z]/.test(p) && /\d/.test(p) && /[^a-z\d]/.test(p) && !/[A-Z]/.test(p) && !/[Il1O0o|]/.test(p), p);
  }
  assert.equal(T.password({ length: 2, sets: ['lower', 'upper', 'digits'] }).length, 2);
  assert.throws(() => T.password({ sets: [] }), /at least one/);
  assert.deepEqual(T.passwordStrength({ length: 16, sets: ['lower', 'upper', 'digits', 'symbols'] }), { bits: 104, label: 'Very strong' });
  assert.equal(T.passwordStrength({ length: 8, sets: ['lower'] }).label, 'Weak');
  // B11: custom symbols, leave-out, passphrase, PIN
  for (let i = 0; i < 100; i++) {
    const p = T.password({ length: 30, sets: ['lower', 'symbols'], sym: '!@# a1', exclude: 'aeiou' });
    assert.match(p, /^[b-df-hj-np-tv-z!@#]{30}$/, p);
    assert.match(p, /[!@#]/);
  }
  assert.equal(T.passwordStrength({ length: 10, sets: ['symbols'], sym: '!!@@' }).bits, 10); // duplicates count once: 2 symbols
  assert.equal(T.passwordStrength({ length: 10, sets: ['digits'], exclude: '0123456789' }).bits, 0);
  const W = (await import('../js/words.js')).default.split(' ');
  assert.equal(W.length, 7776);
  assert.equal(new Set(W).size, 7776);
  const pp = T.passphrase(W, { words: 6, sep: '-' });
  assert.ok(pp.split('-').length >= 6 && pp.split('-').every((w) => /^[a-z]+$/.test(w)), pp);
  const pc = T.passphrase(W, { words: 4, sep: ' ', cap: true, digit: true });
  assert.equal(pc.split(' ').length, 4);
  assert.ok(pc.split(' ').every((w) => /^[A-Z][a-z-]*\d?$/.test(w)) && (pc.match(/\d/g) || []).length === 1, pc);
  assert.deepEqual(T.passphraseStrength(7776, { words: 6 }), { bits: 78, label: 'Strong' });
  assert.equal(T.passphraseStrength(7776, { words: 6, digit: true }).bits, 83);
  assert.match(T.pin(8), /^\d{8}$/);
  assert.deepEqual(T.pinStrength(6), { bits: 20, label: 'Weak' });
  // every word is equally likely: a quick check that the picks spread over the whole list
  const seen = new Set(); for (let i = 0; i < 4000; i++) seen.add(T.passphrase(W, { words: 1 }));
  assert.ok(seen.size > 3000, seen.size);

  // Colour
  const fmt = (s) => { const c = T.colorParse(s); return c && T.colorFormats(c); };
  assert.deepEqual(fmt('#f80'), { hex: '#ff8800', rgb: 'rgb(255, 136, 0)', hsl: 'hsl(32, 100%, 50%)' });
  assert.deepEqual(fmt('rgb(22 121 74 / 50%)'), { hex: '#16794a80', rgb: 'rgba(22, 121, 74, 0.5)', hsl: 'hsla(152, 69%, 28%, 0.5)' });
  assert.equal(fmt('hsla(0,100%,50%,.5)').hex, '#ff000080');
  assert.equal(fmt('16794A').rgb, 'rgb(22, 121, 74)');
  assert.equal(fmt('rgb(300, -5, 0)').hex, '#ff0000');
  for (const bad of ['red', 'rgb(1,2)', '#12345', 'rgb(a,b,c)', '']) assert.equal(T.colorParse(bad), null, bad);
  assert.equal(T.contrast(T.colorParse('#000'), T.colorParse('#fff')), 21);
  assert.equal(T.detectPaste('#16794a')?.slug, 'color');
  assert.equal(T.detectPaste('rgb(1, 2, 3)')?.slug, 'color');
  // CSS Color 4: known values for sRGB red (CSS Color 4 spec examples)
  const info = (t) => { const c = T.colorRead(t); return c && T.colorInfo(c); };
  const red = info('#f00');
  assert.equal(red.oklch, 'oklch(62.8% 0.25768 29.23)');
  assert.equal(red.lab, 'lab(54.29 80.8 69.89)');
  assert.equal(red.p3, 'color(display-p3 0.9175 0.2003 0.1386)');
  assert.equal(red.hwb, 'hwb(0 0% 0%)');
  assert.equal(red.gamut, 'srgb');
  for (const t of ['oklch(62.8% 0.25768 29.23)', 'oklch(0.628 0.25768 29.23deg)', 'lab(54.29 80.8 69.89)', 'lch(54.29 106.84 40.86)', 'color(srgb 1 0 0)', 'color(srgb-linear 1 0 0)', 'hwb(0 0% 0%)', 'hwb(1turn 0 0)', 'oklab(62.8% 0.22486 0.12585)'])
    assert.equal(info(t)?.hex, '#ff0000', t);
  assert.equal(info('oklch(50% 0.1 120 / 50%)').hex.length, 9);
  assert.equal(info('lch(50% 50% 0.5turn / .25)').lch, 'lch(50 75 180 / 0.25)');
  assert.equal(info('oklch(50% 0 0)').oklch, 'oklch(50% 0 0)'); // grey: no hue
  for (const bad of ['oklch(1 2)', 'lab(1 2 3 / 4 / 5)', 'color(cmyk 1 0 0)', 'lab(1deg 2 3)', 'oklch(a b c)', 'hwb()']) assert.equal(T.colorRead(bad), null, bad);
  // wide gamut: P3 red is outside sRGB; HEX falls back to the nearest sRGB colour, OKLCH keeps the exact one
  const p3red = info('color(display-p3 1 0 0)');
  assert.equal(p3red.gamut, 'p3');
  assert.equal(p3red.fit, true);
  assert.equal(p3red.p3, 'color(display-p3 1 0 0)');
  assert.match(p3red.hex, /^#ff[0-2][0-9a-f][0-2][0-9a-f]$/);
  assert.equal(info('oklch(70% 0.4 145)').gamut, 'wide');
  assert.equal(info('color(rec2020 0 1 0)').gamut, 'rec2020');
  assert.equal(info('oklch(100% 0.2 30)').hex, '#ffffff');
  // every format we print reads back to the same HEX, still inside sRGB
  for (let i = 0; i < 400; i++) {
    const hx = '#' + ((i * 2654435761) >>> 8).toString(16).padStart(6, '0').slice(-6), f = info(hx);
    for (const k of ['oklch', 'oklab', 'lab', 'lch', 'p3', 'hex']) { const g = info(f[k]); assert.equal(g.hex, hx, `${hx} via ${f[k]}`); assert.equal(g.gamut, 'srgb', f[k]); }
  }
  // shades: 11 steps, lightest to darkest, the input keeps its own step unchanged
  const sh = T.colorShades(T.colorRead('#3b82f6'));
  assert.deepEqual(sh.map((x) => x.step), T.SHADE_STEPS);
  assert.deepEqual(sh.filter((x) => x.self).map((x) => [x.step, x.hex]), [[500, '#3b82f6']]);
  const Ls = sh.map((x) => parseFloat(x.oklch.slice(6)));
  assert.ok(Ls.every((l, i) => i === 0 || l < Ls[i - 1]), Ls.join());
  assert.ok(T.colorShades(T.colorRead('color(display-p3 0 1 0)')).every((x) => /^#[0-9a-f]{6}$/.test(x.hex)));
  // contrast after blending: 50% black on white is mid grey
  const [fg, bg] = T.blend(T.colorParse('#00000080'), T.colorParse('#fff'));
  assert.deepEqual([fg, bg], [{ r: 127, g: 127, b: 127, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }]);
  assert.deepEqual(T.blend(T.colorParse('#000'), T.colorParse('#ffffff00'))[1], { r: 255, g: 255, b: 255, a: 1 });
  for (const t of ['oklch(62.8% 0.258 29.2)', 'lab(54 80 70)', 'color(display-p3 1 0 0)', 'hwb(0 0% 0%)']) assert.equal(T.detectPaste(t)?.slug, 'color', t);
  assert.notEqual(T.detectPaste('color(1)')?.slug, 'color');

  // JSON to TypeScript
  const ts = T.jsonToTs('{"id":1,"tags":["a"],"orders":[{"sku":"A","qty":2},{"sku":"B","gift":true}],"my-key":null,"mix":[1,"a"]}').out;
  assert.equal(ts, 'export interface Root {\n  id: number;\n  tags: string[];\n  orders: Order[];\n  "my-key": null;\n  mix: (number | string)[];\n}\n\nexport interface Order {\n  sku: string;\n  qty?: number;\n  gift?: boolean;\n}\n');
  assert.equal(T.jsonToTs('[1, 2]', 'ids').out, 'export type Ids = number[];\n');
  assert.ok(T.jsonToTs('{"a":').error);

  // Number bases
  const b = (s, from, to) => T.baseFormat(T.baseParse(s, from), to);
  assert.equal(b('0xff', 10, 2), '11111111');
  assert.equal(b('0b1', 16, 10), '177'); // valid hex digits win over the prefix
  assert.equal(b('-1_000', 10, 16), '-3e8');
  assert.equal(b('18446744073709551615', 10, 16), 'ffffffffffffffff');
  assert.equal(b('zz', 36, 10), '1295');
  assert.throws(() => T.baseParse('12a'), /"a" is not a base-10 digit/);
  assert.throws(() => T.baseParse('0x'), /after the prefix|not a base/);
  assert.throws(() => T.baseParse('  '), /Type a number/);
  console.log('tools 4.11 ok');
}

{
  const T = await import('../js/toolcore.js');
  const iso = (r) => new Date(r.ms).toISOString().slice(0, 16);
  // Offsets, half-hours and daylight saving
  assert.equal(T.tzOffset('Asia/Kolkata', Date.UTC(2026, 11, 2)), 330);
  assert.equal(T.tzOffset('Asia/Kathmandu', Date.UTC(2026, 11, 2)), 345);
  assert.equal(T.tzOffset('America/New_York', Date.UTC(2026, 6, 1)), -240);
  assert.equal(T.tzOffset('America/New_York', Date.UTC(2026, 0, 1)), -300);
  assert.equal(iso(T.tzToUtc('Asia/Kolkata', 2026, 12, 2, 15, 30)), '2026-12-02T10:00');
  assert.equal(iso(T.tzToUtc('Australia/Sydney', 2026, 1, 15, 9, 0)), '2026-01-14T22:00');
  // 2:30 on 8 March 2026 does not exist in New York: it moves to 3:30 EDT
  const gap = T.tzToUtc('America/New_York', 2026, 3, 8, 2, 30);
  assert.equal(gap.note, 'gap'); assert.equal(iso(gap), '2026-03-08T07:30');
  // 1:30 on 1 November 2026 happens twice: the first (EDT) is used
  const rep = T.tzToUtc('America/New_York', 2026, 11, 1, 1, 30);
  assert.equal(rep.note, 'repeat'); assert.equal(iso(rep), '2026-11-01T05:30');
  assert.equal(T.tzToUtc('UTC', 2026, 6, 1, 0, 0).note, null);
  assert.deepEqual(T.tzLocal('Asia/Tokyo', Date.UTC(2026, 11, 2, 15)), { y: 2026, mo: 12, d: 3, h: 0, mi: 0, wd: 'Thu' });
  // Short names
  const dec = Date.UTC(2026, 11, 2), jul = Date.UTC(2026, 6, 1);
  assert.equal(T.tzAbbr('Asia/Kolkata', dec), 'IST');
  assert.equal(T.tzAbbr('America/New_York', dec), 'EST');
  assert.equal(T.tzAbbr('America/New_York', jul), 'EDT');
  assert.equal(T.tzAbbr('Europe/London', jul), 'BST');
  assert.equal(T.tzAbbr('Asia/Tokyo', dec), ''); // no English short name: the offset is shown instead
  assert.equal(T.tzAbbr('UTC', dec), '');
  // Text
  assert.equal(T.tzOffsetText(330), 'UTC+5:30');
  assert.equal(T.tzOffsetText(-240), 'UTC−4');
  assert.equal(T.tzOffsetText(0), 'UTC');
  assert.equal(T.tzDiffText(-630), '−10h 30m');
  assert.equal(T.tzDiffText(45), '+45m');
  assert.equal(T.tzDiffText(0), 'same time');
  assert.equal(T.tzCity('America/Argentina/Buenos_Aires'), 'Buenos Aires');
  // Search
  const zones = T.tzZones();
  assert.ok(zones.length > 300 && zones.includes('UTC'));
  const find = (q) => T.tzName(T.tzFind(q, zones));
  assert.equal(find('new york'), 'America/New_York');
  assert.equal(find('Bangalore'), 'Asia/Kolkata');
  assert.equal(find('kolkata'), 'Asia/Kolkata'); // listed as Asia/Calcutta in Chrome and Node
  assert.equal(T.tzFind('Asia/Kolkata', zones), T.tzFind('Asia/Calcutta', zones));
  assert.equal(find('Saigon'), 'Asia/Ho_Chi_Minh');
  assert.equal(find('pst'), 'America/Los_Angeles');
  assert.equal(find('India (Asia/Kolkata)'), 'Asia/Kolkata');
  assert.equal(find(T.tzOption('Asia/Calcutta')), 'Asia/Kolkata');
  assert.equal(T.tzOption('Asia/Calcutta'), 'Kolkata (Asia/Kolkata)');
  assert.equal(find('Europe/London'), 'Europe/London');
  assert.equal(find('sao p'), 'America/Sao_Paulo');
  assert.equal(T.tzCity('Asia/Calcutta'), 'Kolkata');
  assert.equal(T.tzFind('nowhere-ville', zones), null);
  assert.equal(T.tzFind('ab', zones), null);
  for (const z of Object.values(T.TZ_ALIASES)) assert.ok(T.tzValid(z), z);
  // Planner: Kolkata day, with London and New York
  const start = T.tzToUtc('Asia/Kolkata', 2026, 12, 2, 0, 0).ms;
  const p = T.tzPlanner(['Asia/Kolkata', 'Europe/London', 'America/New_York'], start);
  assert.equal(p.rows[1][0].h, 18); assert.equal(p.rows[1][0].mi, 30);
  assert.equal(p.rows[0][9].work, true); assert.equal(p.rows[0][17].work, true); assert.equal(p.rows[0][18].work, false);
  assert.equal(p.rows[1][14].work, false); // 14:00 Kolkata is 8:30 London: that hour starts before 9:00
  assert.equal(p.rows[1][15].work, true);
  assert.equal(p.rows[2][0].night, false); assert.equal(p.rows[2][14].night, true); // 13:30 / 3:30 New York
  assert.deepEqual(T.tzRanges(p.overlap), []);
  assert.deepEqual(T.tzRanges(T.tzPlanner(['Asia/Kolkata', 'Europe/London'], start).overlap), [[15, 18]]);
  assert.deepEqual(T.tzRanges([true, false, true, true]), [[0, 1], [2, 4]]);
  // Weekends: Sunday in London is off; Friday in Riyadh is off, Sunday is a work day there.
  const sun = T.tzToUtc('Europe/London', 2026, 12, 6, 0, 0).ms, fri = T.tzToUtc('Asia/Riyadh', 2026, 12, 4, 0, 0).ms;
  assert.equal(T.tzPlanner(['Europe/London'], sun).rows[0][10].off, true); assert.equal(T.tzPlanner(['Europe/London'], sun).rows[0][10].work, false);
  assert.equal(T.tzPlanner(['Asia/Riyadh'], fri).rows[0][10].off, true);
  assert.equal(T.tzPlanner(['Asia/Riyadh'], T.tzToUtc('Asia/Riyadh', 2026, 12, 6, 0, 0).ms).rows[0][10].work, true);
  // Custom hours: Kolkata 8:00 to 17:00
  const k8 = T.tzPlanner(['Asia/Kolkata'], start, { 'Asia/Kolkata': [480, 1020] }).rows[0];
  assert.equal(k8[8].work, true); assert.equal(k8[16].work, true); assert.equal(k8[17].work, false);
  // Best hour with no overlap (Kolkata, London, New York): two of three at work, and New York not at night
  const best = T.tzBest(p.rows);
  assert.equal(best.work, 2); assert.equal(p.rows[2][best.i].night, false);
  assert.equal(T.tzBest(p.rows.slice(0, 1)), null);
  // Next clock change: to the minute, both ways, and none for zones without daylight saving
  assert.deepEqual(T.tzNextChange('America/New_York', Date.UTC(2026, 1, 20)), { at: Date.UTC(2026, 2, 8, 7), from: -300, to: -240 });
  assert.deepEqual(T.tzNextChange('Europe/London', Date.UTC(2026, 9, 1)), { at: Date.UTC(2026, 9, 25, 1), from: 60, to: 0 });
  assert.deepEqual(T.tzNextChange('Australia/Lord_Howe', Date.UTC(2026, 8, 20)), { at: Date.UTC(2026, 9, 3, 15, 30), from: 630, to: 660 }); // a half-hour change
  assert.equal(T.tzNextChange('Asia/Kolkata', Date.UTC(2026, 1, 20)), null);
  assert.equal(T.tzNextChange('America/New_York', Date.UTC(2026, 0, 1)), null); // more than 8 weeks away
  // Short names with several meanings are all listed, the usual one first
  const names = T.tzSearchNames(zones);
  assert.deepEqual(names.filter((n) => n.startsWith('IST,')), ['IST, India (Asia/Kolkata)', 'IST, Ireland (Europe/Dublin)', 'IST, Israel (Asia/Jerusalem)']);
  assert.equal(find('IST, Israel (Asia/Jerusalem)'), 'Asia/Jerusalem');
  assert.equal(find('IST'), 'Asia/Kolkata');
  assert.equal(find('EST'), 'America/New_York'); assert.equal(find('AST'), 'America/Halifax'); assert.equal(find('Etc/GMT+5'), 'Etc/GMT+5');
  for (const [k, list] of Object.entries(T.TZ_ALSO)) { assert.equal(T.tzName(T.tzFind(k, zones)), list[0][1], k); list.forEach(([, z]) => assert.ok(T.tzValid(z), z)); }
  // Calendar: UTC times, escaped text, folded lines
  const a = Date.UTC(2026, 11, 5, 7), b = a + 36e5;
  const ics = T.icsEvent('Sync, weekly; team', a, b, 'x'.repeat(100) + '\nnext', 0);
  assert.match(ics, /\r\nDTSTART:20261205T070000Z\r\nDTEND:20261205T080000Z\r\n/);
  assert.match(ics, /SUMMARY:Sync\\, weekly\\; team\r\n/);
  assert.ok(ics.split('\r\n').every((l) => l.length <= 75));
  assert.ok(ics.replace(/\r\n /g, '').includes('x'.repeat(88) + '\\nnext'));
  assert.equal(new URL(T.gcalUrl('M', a, b, 'd')).searchParams.get('dates'), '20261205T070000Z/20261205T080000Z');
  assert.equal(new URL(T.outlookUrl('M', a, b, 'd')).searchParams.get('startdt'), '2026-12-05T07:00:00.000Z');
  console.log('time zones ok');
}

// Batch 2: data correctness
{
  const T = await import('../js/toolcore.js');
  // Timestamp: unit override and the zone a date was read in
  assert.equal(T.parseTime('1516239022', 'milliseconds').date.getTime(), 1516239022);
  assert.equal(T.parseTime('1516239022', 'milliseconds').unit, 'milliseconds');
  assert.equal(T.parseTime('2026-11-27').assumed, 'UTC');
  assert.equal(T.parseTime('2026-11-27 14:30').assumed, 'local');
  assert.equal(T.parseTime('2026-11-27T14:30Z').assumed, null);
  assert.equal(T.parseTime('2026-11-27T14:30+05:30').assumed, null);
  assert.equal(T.parseTime('Thu, 27 Nov 2026 14:30:00 GMT').assumed, null);
  assert.equal(T.parseTime('1516239022').assumed, undefined);
  // UUID v7: same millisecond stays in order; counter overflow moves the time on
  const ids = Array.from({ length: 5000 }, () => T.uuid7(1764253800000));
  assert.deepEqual([...ids].sort(), ids);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(T.uuidInfo(ids.at(-1)).date.getTime() > 1764253800000);
  assert.ok(ids.every((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/.test(x)));
  assert.equal(T.uuidInfo(ids[0]).variant, 'RFC 9562');
  assert.equal(T.uuidInfo('00000000-0000-4000-c000-000000000000').variant, 'Microsoft GUID');
  // Hash compare: hex any case, Base64, SRI, sha256sum and BSD lines
  const h = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', b = T.hexToB64(h);
  assert.equal(b, 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');
  for (const x of [h.toUpperCase(), b, 'sha256-' + b, h + '  file.txt', 'SHA256 (file.txt) = ' + h]) assert.equal(T.hashHex(x), h, x);
  // CSV: formula-like text is guarded only when asked, numbers never
  const c = T.jsonToCsv('[{"a":"=1+2","b":-5,"c":"-5","d":"@SUM(A1)","e":"+1 555 0100","f":"ok"}]', ',', true);
  assert.equal(c.out.split('\n')[1], "'=1+2,-5,-5,'@SUM(A1),'+1 555 0100,ok");
  assert.equal(c.guarded, 3);
  assert.equal(T.jsonToCsv('[{"a":"=1+2"}]').out.split('\n')[1], '=1+2');
  console.log('data checks ok');
}

// Batch 3: secrets are hidden before Share live
{
  const { redactSecrets } = await import('../js/toolcore.js');
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
  const src = `{"token": "${jwt}", "aws": "AKIAIOSFODNN7EXAMPLE",\n"db": "postgres://app:s3cr3tPass@ep-x.neon.tech/db", "password": "hunter22", "name": "Asha"}\n-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----`;
  const r = redactSecrets(src);
  for (const bad of [jwt, 'AKIAIOSFODNN7EXAMPLE', 's3cr3tPass', 'hunter22', 'MIIabc']) assert.ok(!r.text.includes(bad), bad);
  assert.ok(r.text.includes('postgres://app:[hidden]@ep-x.neon.tech/db') && r.text.includes('"password": "[hidden]"') && r.text.includes('"Asha"'));
  assert.deepEqual(r.found.sort(), ['AWS key', 'JWT', 'password in a URL', 'password or secret', 'private key']);
  assert.deepEqual(redactSecrets('const total = price * qty; // risk-assessment-framework-docs').found, []);
  assert.equal(redactSecrets('&lt;pre&gt;password=abc12345&amp;x').text, '&lt;pre&gt;password=[hidden]&amp;x');
  console.log('secret scan ok');
}

// JWT: signatures checked with WebCrypto, warnings, JWE
{
  const { jwtVerify, jwtWarnings, jwtDecode: dec } = await import('../js/toolcore.js');
  const nc = await import('node:crypto');
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const pem = (type, der) => `-----BEGIN ${type}-----\n${Buffer.from(der).toString('base64').match(/.{1,64}/g).join('\n')}\n-----END ${type}-----`;
  const S = crypto.subtle;
  const sign = async (alg, algo, key, payload = { sub: 'x' }, extra = {}) => {
    const d = b({ alg, typ: 'JWT', ...extra }) + '.' + b(payload);
    return d + '.' + Buffer.from(await S.sign(algo, key, new TextEncoder().encode(d))).toString('base64url');
  };
  // HS256, text and Base64URL secrets
  const hk = await S.importKey('raw', new TextEncoder().encode('test-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const hs = await sign('HS256', 'HMAC', hk);
  assert.equal((await jwtVerify(hs, 'test-secret')).ok, true);
  assert.equal((await jwtVerify(hs, 'test-secret\n')).ok, true);
  assert.equal((await jwtVerify(hs, Buffer.from('test-secret').toString('base64url'), 'base64')).ok, true);
  assert.equal((await jwtVerify(hs, 'wrong')).ok, false);
  assert.equal((await jwtVerify(hs.replace(/\.[^.]+\./, '.' + b({ sub: 'admin' }) + '.'), 'test-secret')).ok, false);
  // RS256 / PS384 with SPKI, PKCS#1 and JWK; key confusion; private key refused
  const rsa = await S.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const rs = await sign('RS256', 'RSASSA-PKCS1-v1_5', rsa.privateKey, { sub: 'x' }, { kid: 'k2' });
  const spki = pem('PUBLIC KEY', await S.exportKey('spki', rsa.publicKey));
  assert.equal((await jwtVerify(rs, spki)).ok, true);
  const pkcs1 = nc.createPublicKey(spki).export({ type: 'pkcs1', format: 'pem' });
  assert.equal((await jwtVerify(rs, pkcs1)).ok, true);
  const jwk = await S.exportKey('jwk', rsa.publicKey);
  assert.equal((await jwtVerify(rs, JSON.stringify({ keys: [{ ...jwk, kid: 'k1', n: 'AQAB' }, { ...jwk, kid: 'k2', alg: 'RS256' }] }))).ok, true);
  await assert.rejects(jwtVerify(rs, JSON.stringify({ keys: [{ ...jwk, kid: 'k9' }] })), /No key has kid "k2"/);
  await assert.rejects(jwtVerify(rs, JSON.stringify({ ...jwk, alg: 'RS512' })), /key is for RS512/);
  await assert.rejects(jwtVerify(hs, spki), /key confusion/);
  await assert.rejects(jwtVerify(rs, JSON.stringify(await S.exportKey('jwk', rsa.privateKey))), /private key/);
  await assert.rejects(jwtVerify(rs, pem('PRIVATE KEY', await S.exportKey('pkcs8', rsa.privateKey))), /private key/);
  await assert.rejects(jwtVerify(rs, 'just-a-secret'), /checked with a public key/);
  const pss = await S.generateKey({ name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-384' }, true, ['sign', 'verify']);
  const ps = await sign('PS384', { name: 'RSA-PSS', saltLength: 48 }, pss.privateKey);
  assert.equal((await jwtVerify(ps, pem('PUBLIC KEY', await S.exportKey('spki', pss.publicKey)))).ok, true);
  // ES512 (P-521) JWK; wrong curve; Ed25519
  const ec = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-521' }, true, ['sign', 'verify']);
  const es = await sign('ES512', { name: 'ECDSA', hash: 'SHA-512' }, ec.privateKey);
  assert.equal((await jwtVerify(es, JSON.stringify(await S.exportKey('jwk', ec.publicKey)))).ok, true);
  await assert.rejects(jwtVerify(es, JSON.stringify({ kty: 'EC', crv: 'P-256', x: 'AA', y: 'AA' })), /EC key on P-521/);
  const ed = await S.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const eds = await sign('EdDSA', 'Ed25519', ed.privateKey);
  assert.equal((await jwtVerify(eds, pem('PUBLIC KEY', await S.exportKey('spki', ed.publicKey)))).ok, true);
  // ES256 checked against an X.509 certificate (v3)
  const cert = `-----BEGIN CERTIFICATE-----
MIICJzCCAc6gAwIBAgIJAMXeh+MBCKCDMAoGCCqGSM49BAMCMBgxFjAUBgNVBAMM
DWRldnNoaXJlIHRlc3QwHhcNMjYxMjA1MTQxMDIyWhcNMzYxMjAyMTQxMDIyWjAY
MRYwFAYDVQQDDA1kZXZzaGlyZSB0ZXN0MIIBSzCCAQMGByqGSM49AgEwgfcCAQEw
LAYHKoZIzj0BAQIhAP////8AAAABAAAAAAAAAAAAAAAA////////////////MFsE
IP////8AAAABAAAAAAAAAAAAAAAA///////////////8BCBaxjXYqjqT57PrvVV2
mIa8ZR0GsMxTsPY7zjw+J9JgSwMVAMSdNgiG5wSTamZ44ROdJreBn36QBEEEaxfR
8uEsQkf4vOblY6RA8ncDfYEt6zOg9KE5RdiYwpZP40Li/hp/m47n60p8D54WK84z
V2sxXs7LtkBoN79R9QIhAP////8AAAAA//////////+85vqtpxeehPO5ysL8YyVR
AgEBA0IABOXW6viYwBikj1oYJ3Y4ONRsLYPBRW5D0YD9brCnZ6AFGRZB/gkUaV1Y
+keHJRE6ZO2uBoqjNQIQl6iA7LO9y+CjDTALMAkGA1UdEwQCMAAwCgYIKoZIzj0E
AwIDRwAwRAIgQHB2VcwygSwrwXmiR0foUG+/cN6Ke3brvvdbvKO5wuECIAi7/AwX
TwdBbGfOXz6w9DKeyX/4ARcTQLT0TDl890bk
-----END CERTIFICATE-----`;
  assert.equal((await jwtVerify('eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjZXJ0LXRlc3QiLCJpYXQiOjE3NjQyMjQwMDB9.eV2f-GZgXJn0cDw7biqQD9HfL56PB-hfSK70gm6BuCPnU2hS8U4OzWSH6ZPicqzFMmbQpeQkF36Y5wS2hC-C8g', cert)).ok, true);
  assert.equal((await jwtVerify('eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjZXJ0LXRlc3QiLCJpYXQiOjE3NjQyMjQwMDB9.eV2f-GZgXJn0cDw7biqQD9HfL56PB-hfSK70gm6BuCPnU2hS8U4OzWSH6ZPicqzFMmbQpeQkF36Y5wS2hC-C8g'.slice(0, -2) + 'AA', cert)).ok, false);
  // alg none, JWE, warnings
  const none = b({ alg: 'none' }) + '.' + b({ sub: 'x' }) + '.';
  assert.match((await jwtVerify(none, 'x')).msg, /"none"/);
  const jwe = dec(b({ alg: 'RSA-OAEP', enc: 'A256GCM' }) + '.a.b.c.d');
  assert.ok(jwe.jwe && jwe.header.enc === 'A256GCM');
  const now = Date.UTC(2026, 0, 1);
  const w = (p, hd = { alg: 'HS256' }) => jwtWarnings({ header: hd, payload: p }, now).join(' | ');
  assert.match(w({ sub: 'x' }), /No expiry/);
  assert.match(w({ exp: now / 1000 + 3600 * 24 * 30, iat: now / 1000 }), /30 days/);
  assert.equal(w({ exp: now / 1000 + 3600, iat: now / 1000 }), '');
  assert.match(w({ exp: now + 1000 }), /milliseconds/);
  assert.match(w({ exp: '1700000000' }), /exp is text/);
  assert.match(w({ exp: now / 1000 + 60, nbf: now / 1000 + 30 }), /Not valid yet/);
  assert.match(w({ exp: 1 }, { alg: 'None', jku: 'https://x.test/k' }), /"none".*key at https:\/\/x\.test/);
  console.log('jwt verify ok');
}

// Files and checksums: MD5, CRC32, HMAC, Base64 bytes, sniffing
{
  const { md5, crc32, hashBytes, hmacHex, keyBytes, bytesB64, dataUri, b64notes, sniff, hexDump, bytesText, b64bytes } = await import('../js/toolcore.js');
  const nc = await import('node:crypto');
  const te = (t) => new TextEncoder().encode(t);
  assert.equal(md5(te('')), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5(te('abc')), '900150983cd24fb0d6963f7d28e17f72');
  for (const n of [1, 55, 56, 63, 64, 65, 119, 120, 1000, 100003]) {
    const b = nc.randomBytes(n);
    assert.equal(md5(b), nc.createHash('md5').update(b).digest('hex'), 'md5 ' + n);
    assert.equal(await hashBytes(b, 'SHA-256'), nc.createHash('sha256').update(b).digest('hex'));
    assert.equal(await hmacHex(b, te('k'), 'SHA-512'), nc.createHmac('sha512', 'k').update(b).digest('hex'));
  }
  assert.equal(crc32(te('123456789')), 'cbf43926');
  assert.equal(crc32(te('')), '00000000');
  assert.deepEqual([...keyBytes('0aFF', 'hex')], [10, 255]);
  assert.throws(() => keyBytes('abc', 'hex'), /not hex/);
  assert.deepEqual([...keyBytes('AP8=', 'base64')], [0, 255]);
  assert.equal(bytesB64(new Uint8Array([251, 255]), true), '-_8');
  assert.deepEqual(dataUri('data:image/png;base64,iVBO'), { mime: 'image/png', rest: 'iVBO' });
  assert.deepEqual(dataUri('data:;charset=utf-8;base64,aGk='), { mime: 'application/octet-stream', rest: 'aGk=' });
  assert.equal(dataUri('aGk='), null);
  assert.deepEqual(b64notes('aGVsbG8_\nd29ybA'), ['URL-safe alphabet (- and _)', 'spaces and line breaks skipped', 'missing = padding added']);
  assert.deepEqual(b64notes('aGk='), []);
  assert.equal(sniff(b64bytes('iVBORw0KGgo=')).ext, 'png');
  assert.equal(sniff(te('RIFF0000WEBPVP8 ')).ext, 'webp');
  assert.equal(sniff(te('hello')).ext, 'bin');
  assert.equal(hexDump(te('Hi\n')), '00000000  48 69 0a                                         |Hi.|');
  assert.match(hexDump(new Uint8Array(300)), /… and 44 more bytes$/);
  assert.equal(bytesText(1536), '1.5 KB');
  console.log('files and checksums ok');
}

// Batch 6: JSON repair with a receipt, error positions, paths, filter, stats.
{
  const { jsonRepair, jsonParse, jsonView, jsonQuery, jsonStats, errorSnippet, pathJoin } = await import('../js/toolcore.js');
  const ok = (src, want, fixes) => {
    const r = jsonRepair(src);
    assert.ok(r.text, `${src} → ${r.error}`);
    assert.deepEqual(JSON.parse(r.text), want, src);
    for (const f of fixes) assert.ok(r.fixes.some((x) => x.includes(f)), `${src}: no "${f}" in ${r.fixes}`);
    return r;
  };
  // Valid JSON comes back unchanged, with nothing to report.
  const same = '{"a":[1,2.5e3,-0.5,"x\\n\\u00e9"],"b":{"c":null,"d":true},"id":12345678901234567890}';
  { const r = jsonRepair(same); assert.deepEqual(r.fixes, []); assert.deepEqual(jsonParse(r.text).value, jsonParse(same).value); }
  ok("// c\n{a: 'x', /* b */ 'b': [1,2,], c: True, d: None, e: NaN,}", { a: 'x', b: [1, 2], c: true, d: null, e: null },
    ['removed 2 comments', 'quotes around 4 keys', '2 single-', '2 Python', 'NaN', '2 trailing commas']);
  ok('```json\n{"a":1}\n```', { a: 1 }, ['code fence']);
  ok('{"a":1}\n{"a":2}', [{ a: 1 }, { a: 2 }], ['wrapped 2 values']);
  ok('{"a": [1, 2, {"b": "cut', { a: [1, 2, { b: 'cut' }] }, ['string left open', 'closed 3 brackets']);
  ok('{\\"a\\":\\"x\\"}', { a: 'x' }, ['turned \\" back']);
  ok('{"a" 1 "b": 2}', { a: 1, b: 2 }, ['missing colon', 'missing comma']);
  ok('[1 2,, 3]]', [1, 2, 3], ['1 missing comma', 'extra comma', 'stray closing']);
  ok('{"a":}', { a: null }, ['missing value']);
  ok('{v: 1.2.3, d: 2026-01-01, z: 007, h: 0x1F, p: +1, f: .5}', { v: '1.2.3', d: '2026-01-01', z: '007', h: 31, p: 1, f: 0.5 }, ['2 bare words', '4 numbers']);
  ok('{“a”: ‘b’}', { a: 'b' }, ['2 single- or curly']);
  ok('{"a": "x\ty\nz", "b": "\\q\\x41\\\'"}', { a: 'x\ty\nz', b: "\\qA'" }, ['2 raw line breaks', '3 invalid escapes']);
  ok('{名前: "x"}', { 名前: 'x' }, ['quotes around 1 key']);
  assert.equal(jsonRepair('{"id": 12345678901234567890,}').text, '{"id":12345678901234567890}'); // big numbers stay exact
  assert.match(jsonRepair('{"a": (1)}').error, /unexpected "\(" on line 1/);
  assert.match(jsonRepair('  ').error, /no JSON/);
  // Positions for every error, even where Chrome names none.
  assert.deepEqual(jsonParse('// x\n{}'), { error: "Unexpected token '/'", line: 1, col: 1 });
  assert.deepEqual([jsonParse('{\n  "a": 1\n  "b": 2\n}').line, jsonParse('{\n  "a": 1\n  "b": 2\n}').col], [3, 3]);
  assert.deepEqual([jsonParse('[1,2').line, jsonParse('[1,2').col], [1, 5]);
  assert.equal(errorSnippet('{\n  "a": 1 "b"\n}', 2, 10), '  "a": 1 "b"\n         ^');
  assert.equal(errorSnippet('x'.repeat(200), 1, 100), '…' + 'x'.repeat(60) + '…\n' + ' '.repeat(31) + '^');
  // Paths and the filter use the same syntax.
  assert.equal(pathJoin('', 'order'), '.order');
  assert.equal(pathJoin('', 0), '.[0]');
  assert.equal(pathJoin('.a', 'odd key'), '.a["odd key"]');
  const doc = { order: { items: [{ sku: 'A' }, { sku: 'B' }, { n: 1 }] }, 'odd key': [5, 6] };
  assert.deepEqual(jsonQuery(doc, '.order.items[*].sku'), { value: ['A', 'B'], count: 2, many: true });
  assert.deepEqual(jsonQuery(doc, '$.order.items[-1]').value, { n: 1 });
  assert.deepEqual(jsonQuery(doc, '["odd key"][1]').value, 6);
  assert.deepEqual(jsonQuery(doc, '.order.*').count, 1);
  assert.deepEqual(jsonQuery(doc, '.'), { value: doc, count: 1, many: false });
  assert.match(jsonQuery(doc, '.order.nope').error, /Nothing at/);
  assert.match(jsonQuery(doc, '.order..x').error, /Can't read the path/);
  assert.deepEqual(jsonStats(doc), { values: 12, depth: 4 });
  // jsonView: style, filter, nested-string hint.
  assert.equal(jsonView('{"a":[1,2]}', { style: 'string' }).out, '"{\\"a\\":[1,2]}"');
  assert.equal(jsonView('{"a":[1,2]}', { style: 'minify', query: '.a[0]' }).out, '1');
  assert.equal(jsonView('"{\\"a\\":1}"').nested, true);
  assert.equal(jsonView('"plain"').nested, false);
  assert.equal(jsonView('{"a":1}', { query: '.b' }).queryError, 'Nothing at .b.');
  console.log('json repair ok');
}

// 4.13: JSON Compare by key, ignore, any order, JSON Patch; CSV list styles and nesting; TS options and Zod.
{
  const { jsonDiff, jsonPatch, jsonLines, jsonParse, jsonToCsv, csvToJson, jsonToTs } = await import('../js/toolcore.js');
  const ops = (d) => d.map((x) => `${x.op} ${x.path}${x.pa ? ' was ' + x.pa : ''}`);
  const A = { users: [{ id: 1, n: 'a' }, { id: 2, n: 'b' }], meta: { at: 1, req: 'x' } };
  const B = { users: [{ id: 0, n: 'z' }, { id: 1, n: 'a' }, { id: 2, n: 'B' }], meta: { at: 2, req: 'y' } };
  assert.deepEqual(ops(jsonDiff(A, B, { byKey: true, ignore: ['at', '.meta.req'] })), ['changed .users[2].n was .users[1].n', 'added .users[0]']);
  assert.deepEqual(jsonDiff(A, B, { byKey: true }).keys, [['.users', 'id']]);
  assert.equal(jsonDiff(A, B).length, 7); // by position, one insertion looks like many changes
  assert.deepEqual(ops(jsonDiff({ l: [{ x: [1, 2] }, { x: [3] }] }, { l: [{ x: [9, 1, 2] }, { x: [3] }] }, { ignore: ['.l[*].x[0]'] })), ['changed .l[0].x[1]', 'added .l[0].x[2]']);
  assert.deepEqual(ops(jsonDiff([3, 1, 2, 2], [2, 1, 3, 4], { anyOrder: true })), ['removed .[3]', 'added .[3]']);
  assert.deepEqual(jsonDiff([{ id: 1 }, { id: 1 }], [{ id: 1 }], { byKey: true }).keys, []); // ids must be unique
  // jsonPatch: applying it to A must give B exactly
  const apply = (doc, list) => {
    doc = structuredClone(doc);
    for (const o of list) {
      const ks = o.path.split('/').slice(1).map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'));
      if (!ks.length) { doc = o.value; continue; }
      const last = ks.pop(), at = ks.reduce((x, k) => x[k], doc);
      if (Array.isArray(at)) at.splice(+last, o.op === 'add' ? 0 : 1, ...(o.op === 'remove' ? [] : [o.value]));
      else if (o.op === 'remove') delete at[last]; else at[last] = o.value;
    }
    return doc;
  };
  for (const [a, b] of [[A, B], [[1, 2, 3, 4], [1]], [{ 'a/b': [1, { '~': 2 }, 3] }, { 'a/b': [0], c: [] }], [1, { x: 1 }], [{ l: [[1, 2, 3], 4] }, { l: [[1], 4, 5] }]]) {
    assert.deepEqual(apply(a, jsonPatch(a, b)), b);
  }
  assert.deepEqual(jsonPatch([1, 2, 3], [1]).map((o) => o.path), ['/2', '/1']);
  assert.deepEqual(jsonPatch({ 'a/b': 1 }, { 'a/b': 2, '~': 0 }), [{ op: 'replace', path: '/a~1b', value: 2 }, { op: 'add', path: '/~0', value: 0 }]);
  // jsonLines prints like JSON.stringify and knows each path's lines
  const doc = { a: [1, { b: [] }], 'odd key': null, e: {} };
  const L = jsonLines(doc);
  assert.equal(L.lines.join('\n'), JSON.stringify(doc, null, 2));
  assert.deepEqual([L.spans.get('.a[1]'), L.spans.get('.["odd key"]'), L.spans.get('.')], [[3, 5], [7, 7], [0, 9]]);
  assert.equal(jsonLines(jsonParse('[12345678901234567890]').value).lines[1], '  12345678901234567890');

  // CSV list styles, JSON Lines in, nesting back
  const J = '[{"id":1,"u":{"tags":["x","y"]},"items":[{"sku":"A"},{"sku":"B"}]},{"id":2,"u":{"tags":[]},"items":[]}]';
  assert.equal(jsonToCsv(J, ',', false, 'join').out, 'id,u.tags,items\n1,x; y,"[{""sku"":""A""},{""sku"":""B""}]"\n2,,');
  assert.equal(jsonToCsv(J, ',', false, 'index').out, 'id,u.tags.0,u.tags.1,items.0.sku,items.1.sku\n1,x,y,A,B\n2,,,,');
  const R = jsonToCsv(J, ',', false, 'rows');
  assert.equal(R.out, 'id,u.tags,items.sku\n1,x,A\n1,y,B\n2,,');
  assert.deepEqual([R.rows, R.records], [3, 2]);
  const nl = jsonToCsv('{"a":1}\n\n{"a":2,"b":"x"}\n');
  assert.deepEqual([nl.out, nl.jsonl], ['a,b\n1,\n2,x', true]);
  assert.ok(jsonToCsv('{"a":1}\n{"a":').error);
  const round = '[{"id":1,"u":{"name":"A","tags":["x"]},"ok":true},{"id":2,"u":{"name":"B","tags":[]},"ok":false}]';
  assert.deepEqual(JSON.parse(csvToJson(jsonToCsv(round).out, { nested: true }).out), JSON.parse(round)); // round trip
  assert.deepEqual(JSON.parse(csvToJson('a.0,a.1,b.x,b,c.d\n1,2,3,4,5', { nested: true }).out), [{ a: [1, 2], 'b.x': 3, b: 4, c: { d: 5 } }]);
  const proto = JSON.parse(csvToJson('__proto__.x,__proto__\n1,2', { nested: true }).out)[0];
  assert.deepEqual([Object.keys(proto), ({}).x], [['__proto__.x', '__proto__'], undefined]); // nothing reaches Object.prototype
  assert.deepEqual(JSON.parse(csvToJson('a.b\n1').out), [{ 'a.b': 1 }]); // nesting is opt-in

  // TypeScript options and Zod
  const S = '{"id":1,"tags":["a"],"o":[{"k":"A"},{"k":"B","g":true}],"m":[1,null]}';
  assert.equal(jsonToTs(S, 'Root', { decl: 'type', exp: false, readonly: true, undef: true }).out, 'type Root = {\n  readonly id: number;\n  readonly tags: string[];\n  readonly o: OItem[];\n  readonly m: (number | null)[];\n};\n\ntype OItem = {\n  readonly k: string;\n  readonly g?: boolean | undefined;\n};\n');
  const z = jsonToTs(S, 'Root', { zod: true });
  assert.equal(z.out, "import { z } from 'zod';\n\nexport const OItemSchema = z.object({\n  k: z.string(),\n  g: z.boolean().optional(),\n});\nexport type OItem = z.infer<typeof OItemSchema>;\n\nexport const RootSchema = z.object({\n  id: z.number(),\n  tags: z.array(z.string()),\n  o: z.array(OItemSchema),\n  m: z.array(z.number().nullable()),\n});\nexport type Root = z.infer<typeof RootSchema>;\n");
  assert.equal(z.count, 2);
  assert.equal(jsonToTs('{"a":1}\n{"a":2,"b":"x"}').out, 'export interface Root {\n  a: number;\n  b?: string;\n}\n'); // samples merged
  assert.equal(jsonToTs('[1,"a"]', 'ids', { zod: true }).out, "import { z } from 'zod';\n\nexport const IdsSchema = z.array(z.union([z.number(), z.string()]));\nexport type Ids = z.infer<typeof IdsSchema>;\n");
  console.log('json family ok');
}
{
  // Time and schedules: cron formats, zones, daylight saving, IDs that carry a time, log notes
  const T = await import('../js/toolcore.js');
  const P = T.cronParse;
  assert.equal(P('0 */5 * * * *').dialect, 'spring');
  assert.equal(P('0 0 12 ? * MON-FRI').dialect, 'quartz');
  assert.equal(P('0 0 12 ? * MON-FRI 2030').dialect, 'quartz');
  assert.equal(P('cron(0 12 ? * MON-FRI *)').dialect, 'aws');
  assert.equal(P('0 9 * * 1-5').dialect, 'unix');
  assert.throws(() => P('0 0 12 * * MON', 'quartz'), /exactly one/);
  assert.throws(() => P('@daily', 'quartz'));
  const run = (e, d, from, z = 'UTC') => iso(T.cronNext(P(e, d), from, 1, z))[0];
  assert.equal(run('0 0 L * ? *', 'aws', Date.UTC(2026, 1, 3)), '2026-02-28T00:00:00.000Z');
  assert.equal(run('0 0 0 ? * 6L', 'quartz', Date.UTC(2026, 11, 1)), '2026-12-25T00:00:00.000Z'); // last Friday
  assert.equal(run('0 0 0 ? * 6#3', 'quartz', Date.UTC(2026, 11, 1)), '2026-12-18T00:00:00.000Z'); // third Friday
  assert.equal(run('0 0 0 15W * ?', 'quartz', Date.UTC(2026, 10, 1)), '2026-11-16T00:00:00.000Z'); // 15th is a Sunday
  assert.equal(run('0 0 0 LW * ?', 'quartz', Date.UTC(2026, 9, 1)), '2026-10-30T00:00:00.000Z');
  assert.equal(run('0 9 * * *', 'unix', Date.UTC(2026, 11, 1), 'Asia/Kolkata'), '2026-12-01T03:30:00.000Z');
  const ny = (e, from) => T.cronNext(P(e), from, 1, 'America/New_York')[0];
  assert.equal(ny('30 2 * * *', Date.UTC(2026, 2, 8, 5)).dst, 'gap');
  assert.equal(ny('30 1 * * *', Date.UTC(2026, 10, 1, 4)).dst, 'repeat');
  const as = (e, to) => T.cronAs(P(e), to).text;
  assert.equal(as('*/15 9-17 * * MON-FRI', 'quartz'), '0 */15 9-17 ? * MON-FRI');
  assert.equal(as('*/15 9-17 * * MON-FRI', 'aws'), 'cron(*/15 9-17 ? * MON-FRI *)');
  assert.equal(as('0 9 * * 1-5', 'quartz'), '0 0 9 ? * 2-6'); // Quartz counts Sunday as 1
  assert.equal(as('0 0 9 ? * 2-6', 'unix'), '0 9 * * 1-5');
  assert.ok(T.cronAs(P('0 9 1 * MON'), 'quartz').error); // either-day rule has no Quartz form
  // Times: a zone for dates without one, IDs, named epochs, formats, log notes
  const k = T.parseTime('2026-11-27 14:30', 'auto', 'Asia/Kolkata');
  assert.equal(k.date.toISOString(), '2026-11-27T09:00:00.000Z');
  assert.equal(k.assumed, 'Asia/Kolkata');
  assert.equal(T.parseTime('2026-03-08 02:30', 'auto', 'America/New_York').dst, 'gap');
  assert.equal(T.parseTime('507f1f77bcf86cd799439011').unit, 'ObjectId');
  assert.equal(T.parseTime('507f1f77bcf86cd799439011').date.toISOString(), '2012-10-17T21:13:27.000Z');
  assert.equal(T.parseTime('01ARYZ6S41TSV4RRFFQ69G5FAV').date.getTime(), 1469918176385);
  assert.equal(T.parseTime('621355968000000000', 'ticks').date.getTime(), 0);
  assert.equal(T.parseTime('116444736000000000', 'filetime').date.getTime(), 0);
  assert.equal(T.parseTime('25569.5', 'excel', 'UTC').date.toISOString(), '1970-01-01T12:00:00.000Z');
  const f = T.timeFormats(Date.UTC(2026, 11, 31, 20), 'Asia/Kolkata'); // 2027-01-01 01:30 IST
  assert.equal(f.iso, '2027-01-01T01:30:00+05:30');
  assert.equal(f.isoWeek, '2026-W53-5');
  assert.equal(T.timeFormats(0, 'UTC').ticks, '621355968000000000');
  const log = 'v1.2.3 at 1764253800 id=42 ok 2026-11-27T14:30:00Z end 9999999999';
  assert.equal(T.timeFinds(log).length, 2);
  assert.equal(T.timeFinds('{"at":1795770764,"port":8080,"t":"12:30:00"}').length, 1); // JSON values count
  assert.equal(T.timeAnnotate(log, 'Asia/Kolkata'), 'v1.2.3 at 1764253800 [2025-11-27 20:00:00 IST] id=42 ok 2026-11-27T14:30:00Z [2026-11-27 20:00:00 IST] end 9999999999');
  assert.equal(T.detectPaste('1795770000000000').slug, 'timestamp');
  assert.equal(T.detectPaste('507f1f77bcf86cd799439011').what, 'a MongoDB ObjectId');
  assert.equal(T.detectPaste('00000000000000000000aaaa'), null); // 1970: just hex
  assert.equal(T.detectPaste('0 0 12 ? * MON-FRI').slug, 'cron');
  assert.equal(T.detectPaste('cron(0 12 ? * MON-FRI *)').slug, 'cron');
  assert.equal(T.detectPaste('0 0 18 ? * 6L').slug, 'cron');
  console.log('time and schedules ok');
}
{
  // Bits and IDs: fixed widths, IEEE 754, UUID v5/v6, ULID
  const T = await import('../js/toolcore.js');
  let r = T.intBits(-1n, 8); assert.equal(r.bits, '11111111'); assert.equal(r.unsigned, 255n); assert.ok(r.fitsSigned && !r.fitsUnsigned);
  r = T.intBits(200n, 8); assert.equal(r.signed, -56n); assert.ok(!r.fitsSigned && r.fitsUnsigned);
  assert.ok(!T.intBits(300n, 8).fitsUnsigned);
  const f = (x, w) => T.floatFromBits(T.floatBits(x, w), w);
  assert.equal(f(0.1, 32).exact, '0.100000001490116119384765625');
  assert.equal(f(0.1, 64).exact, '0.1000000000000000055511151231257827021181583404541015625');
  assert.ok(f(-0, 32).kind === 'zero' && f(-0, 32).sign);
  assert.equal(f(NaN, 16).kind, 'NaN'); assert.equal(f(Infinity, 16).kind, 'infinity');
  const h16 = (x) => T.floatBits(x, 16).toString(16).padStart(4, '0');
  assert.deepEqual([1, -2, 65504, 65520, 65519, 2 ** -24, 2 ** -25, 1.5 * 2 ** -25, 2 ** -14, 0.1, 1 + 2 ** -11, 1 + 3 * 2 ** -11].map(h16),
    ['3c00', 'c000', '7bff', '7c00', '7bff', '0001', '0000', '0001', '0400', '2e66', '3c00', '3c02']); // ties go to even
  assert.equal(f(0.1, 16).exact, '0.0999755859375');
  assert.equal(T.floatFromBits(1n, 16).kind, 'subnormal');
  if (Math.f16round) for (const x of [1 / 3, 1e-5, 6e-8, 3e-8, 65519.99, 1234.5678, -0.0001]) assert.equal(f(x, 16).value, Math.f16round(x));
  assert.equal(await T.uuid5('python.org', T.UUID_NS.DNS), '886313e1-3b8a-5372-9b90-0c9aee199e5d');
  const u = '0190a8c4-1f2e-7a3b-8c4d-5e6f708192a3';
  assert.equal(T.ulidToUuid(T.uuidToUlid(u)), u);
  assert.equal(T.ulidToUuid('01ARZ3NDEKTSV4RRFFQ69G5FAV'), '01563e3a-b5d3-d676-4c61-efb99302bd5b');
  assert.equal(T.ulidToUuid('8ZZZZZZZZZZZZZZZZZZZZZZZZZ'), null); // over 128 bits
  assert.match(T.ulid(), /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
  const v6 = T.uuidInfo('1ec9414c-232a-6b00-b3c8-9e6bdeced846'), v1 = T.uuidInfo('c232ab00-9414-11ec-b3c8-9e6bdeced846'); // RFC 9562 test vectors
  assert.equal(v6.date.toISOString(), '2022-02-22T19:22:22.000Z'); assert.equal(v1.date.toISOString(), v6.date.toISOString());
  assert.equal(v1.node, '9e:6b:de:ce:d8:46'); assert.equal(v1.clockSeq, 0x33c8); assert.equal(v1.mac, true);
  console.log('bits and ids ok');
}


// 4.15: byte sizes, SSH keys (checked against ssh-keygen), certificates (checked against openssl), JWT signing
{
  const C = await import('../js/toolcore.js');
  assert.equal(C.parseBytes('1,048,576').bytes, 1048576);
  assert.equal(C.parseBytes('1.5 GB').bytes, 1.5e9);
  assert.equal(C.parseBytes('1.5 GB', true).bytes, 1.5 * 1024 ** 3);
  assert.equal(C.parseBytes('2 MiB').bytes, 2097152);
  assert.equal(C.parseBytes('100 Mbit').bytes, 12.5e6);
  assert.equal(C.parseBytes('8 Kb').bytes, 1000); // capital prefix + lowercase b = bits
  assert.equal(C.parseBytes('8 kb').bytes, 8000);
  assert.equal(C.parseBytes('ten GB'), null);
  assert.equal(C.humanBytes(1e12, true), '931.32 GiB');
  assert.deepEqual(C.byteSizes(1536).iec.slice(0, 3), [['B', '1536'], ['KiB', '1.5'], ['MiB', '0.00146484375']]);
  const seed = new Uint8Array(32).map((_, i) => i + 1);
  const pk8 = new Uint8Array([0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x70, 4, 0x22, 4, 0x20, ...seed]);
  const pub = C.b64bytes((await crypto.subtle.exportKey('jwk', await crypto.subtle.importKey('pkcs8', pk8, { name: 'Ed25519' }, true, ['sign']))).x);
  const k = await C.sshEd25519(seed, pub, 'test@devshire', new Uint8Array([1, 2, 3, 4]));
  assert.equal(k.publicKey, 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHm1Vi6P5lT5QHixEuipi6eQH4U65pW+1+DjkQutBJZk test@devshire');
  assert.equal(k.fingerprint, 'SHA256:eVkCKHnc5RjanBduU2vmOecbFl3M9wOgHdk24INJytY');
  assert.match(k.privateKey, /^-----BEGIN OPENSSH PRIVATE KEY-----\n(?:[A-Za-z0-9+/=]{1,70}\n)+-----END OPENSSH PRIVATE KEY-----\n$/);
  const pem = "-----BEGIN CERTIFICATE-----\nMIIBuzCCAWCgAwIBAgIJAJlSkLbHvWRyMAoGCCqGSM49BAMCMEMxCzAJBgNVBAYT\nAklOMRUwEwYDVQQKDAxFeGFtcGxlIExhYnMxHTAbBgNVBAMMFEV4YW1wbGUgTGFi\ncyBSb290IENBMB4XDTI2MTIwNzA5NTM1OFoXDTMxMTIwNjA5NTM1OFowGzEZMBcG\nA1UEAwwQc2hvcC5leGFtcGxlLmNvbTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IA\nBLozkJsN5uPPEmaSYYSwcUVcOTrJAU0lw8xhacuuHtNJ9A+DAxTV2xhH+wtprjrr\nr3h934XQ99rSFIlbbU5tmx2jZTBjMDEGA1UdEQQqMCiCEHNob3AuZXhhbXBsZS5j\nb22CFHd3dy5zaG9wLmV4YW1wbGUuY29tMBMGA1UdJQQMMAoGCCsGAQUFBwMBMA4G\nA1UdDwEB/wQEAwIHgDAJBgNVHRMEAjAAMAoGCCqGSM49BAMCA0kAMEYCIQDTBWc4\n2IVgjFG4fpgrIV8ZGStaPfurQWhZT/ks8YKcUAIhAMQ4HCbKywSiF7JSEX8O/7ON\nVtLCTCrfGNNEPf/q5O0h\n-----END CERTIFICATE-----\n";
  const [c] = await C.certsFromText(pem);
  assert.equal(c.sha256, '8F:D3:B5:66:33:B8:C1:DF:22:DB:A1:DD:13:22:D7:BD:8A:20:52:E2:E2:13:57:E3:9E:E0:5C:AE:31:60:74:E1');
  assert.equal(c.serial, '99:52:90:B6:C7:BD:64:72');
  assert.equal(c.notAfter.toISOString(), '2031-12-06T09:53:58.000Z');
  assert.equal(c.subject.text, 'CN=shop.example.com');
  assert.equal(c.issuer.text, 'C=IN, O=Example Labs, CN=Example Labs Root CA');
  assert.deepEqual(c.san, ['shop.example.com', 'www.shop.example.com']);
  assert.deepEqual(c.key, { type: 'EC P-256', size: 256 });
  assert.deepEqual([c.keyUsage, c.extKeyUsage, c.ca, c.selfSigned], [['Digital signature'], ['TLS server'], false, false]);
  assert.deepEqual(C.certWarnings(c, Date.UTC(2032, 0, 1)), ['Expired: browsers and clients will refuse it.']);
  await assert.rejects(C.certsFromText('-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'), /private key/);
  await assert.rejects(C.certsFromText('-----BEGIN CERTIFICATE-----\nMIIBAAAA\n-----END CERTIFICATE-----'), /not a readable/);
  const j = await C.jwtSign('HS256', '{"kid":"a","alg":"none"}', '{"sub":"1"}', 'k'.repeat(32));
  assert.deepEqual(C.jwtDecode(j.token).header, { alg: 'HS256', typ: 'JWT', kid: 'a' });
  assert.equal((await C.jwtVerify(j.token, 'k'.repeat(32))).ok, true);
  assert.equal(j.weak, '');
  assert.match((await C.jwtSign('HS512', '', '{}', 'short')).weak, /needs at least 64/);
  await assert.rejects(C.jwtSign('HS256', '', '[1]', 'x'), /JSON object/);
  await assert.rejects(C.jwtSign('RS256', '', '{}', 'x'), /supports HS256/);
  console.log('keys, certificates and sizes ok');
}

// YAML, subnets, chmod, HTML entities, escapes, HTTP status codes
{
const C = await import('../js/toolcore.js');
const Y = (s) => { const r = C.yamlParse(s); if (r.error) throw new Error(`line ${r.line}: ${r.error}`); return r.value; };
// YAML basics
assert.deepEqual(Y('a: 1\nb: two\nc: true\nd: null\ne: ~\nf: 1.5\ng: "x: y"\nh: \'it\'\'s\''), { a: 1, b: 'two', c: true, d: null, e: null, f: 1.5, g: 'x: y', h: "it's" });
assert.deepEqual(Y('list:\n  - a\n  - b\nsame:\n- x\n- y'), { list: ['a', 'b'], same: ['x', 'y'] });
assert.deepEqual(Y('- name: a\n  port: 80\n- name: b\n  tags: [x, "y", 3]\n'), [{ name: 'a', port: 80 }, { name: 'b', tags: ['x', 'y', 3] }]);
assert.deepEqual(Y('a: {b: 1, c: [1, 2], d: "e, f"}  # note'), { a: { b: 1, c: [1, 2], d: 'e, f' } });
assert.deepEqual(Y('url: http://x.com:8080/a#b # c\npath: C:\\dir'), { url: 'http://x.com:8080/a#b', path: 'C:\\dir' });
assert.deepEqual(Y('s: |\n  line 1\n  line 2\nf: >\n  one\n  two\n\n  three\nk: |-\n  x\nz: 1'), { s: 'line 1\nline 2\n', f: 'one two\nthree\n', k: 'x', z: 1 });
assert.deepEqual(Y('keep: |+\n  a\n\nnext: 1'), { keep: 'a\n\n', next: 1 });
assert.deepEqual(Y('base: &b\n  x: 1\n  y: 2\nuse:\n  <<: *b\n  y: 3\nref: *b'), { base: { x: 1, y: 2 }, use: { y: 3, x: 1 }, ref: { x: 1, y: 2 } });
assert.deepEqual(Y('- - a\n  - b\n- - c'), [['a', 'b'], ['c']]);
assert.deepEqual(Y('---\na: 1\n---\nb: 2\n'), [{ a: 1 }, { b: 2 }]);
assert.deepEqual(Y('plain text\n  more'), 'plain text more');
assert.deepEqual(Y('{"json": [1, 2, {"ok": true}]}'), { json: [1, 2, { ok: true }] });
assert.deepEqual(Y('n: 12345678901234567890\nh: 0x1F\no: 0o17\nv: !!str 0123\nempty:\n'), { n: 12345678901234567890n, h: 31, o: 15, v: '0123', empty: null });
assert.deepEqual(Y('"quoted key": 1\n__proto__: x'), JSON.parse('{"quoted key": 1, "__proto__": "x"}'));
assert.equal(Object.getPrototypeOf(Y('__proto__: {a: 1}')), Object.prototype);
assert.deepEqual(Y('msg: "line\\none \\u00e9"\nmulti: "a\n  b"'), { msg: 'line\none é', multi: 'a b' });
// Compose / Kubernetes / Actions shapes
const compose = Y(`version: "3.9"
services:
  web:
    image: nginx:1.25
    ports:
      - "8080:80"
    environment:
      - KEY=value
    depends_on: [db]
  db:
    image: postgres:16   # database
`);
assert.deepEqual(compose.services.web.ports, ['8080:80']);
assert.equal(compose.services.db.image, 'postgres:16');
const k8s = Y(`apiVersion: apps/v1
kind: Deployment
metadata:
  name: app
  labels: {app: web}
spec:
  template:
    spec:
      containers:
        - name: web
          image: app:1.0
          args: ["--port", "80"]
          resources:
            limits:
              memory: 128Mi
`);
assert.equal(k8s.spec.template.spec.containers[0].resources.limits.memory, '128Mi');
const gha = Y(`on:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run
        run: |
          npm ci
          npm test
`);
assert.equal(gha.jobs.test.steps[1].run, 'npm ci\nnpm test\n');
assert.deepEqual(Object.keys(gha), ['on', 'jobs']);
// warnings and errors
let r = C.yamlParse('country: no\nversion: 1.10\nmode: 0755\ntime: 12:30');
assert.equal(r.warnings.length, 4, JSON.stringify(r.warnings));
assert.deepEqual(r.value, { country: 'no', version: 1.1, mode: 755, time: '12:30' });
r = C.yamlParse('a: 1\n  b: 2'); assert.ok(r.error && r.line === 2, JSON.stringify(r));
r = C.yamlParse('a:\n  b: 1\n c: 2'); assert.ok(r.error, JSON.stringify(r));
r = C.yamlParse('a: [1, 2'); assert.ok(r.error && r.line === 1, JSON.stringify(r));
r = C.yamlParse('a: *nope'); assert.match(r.error, /isn't defined/);
r = C.yamlParse('a:\n\tb: 1'); assert.match(r.error, /tabs/);
r = C.yamlParse('a: 1\na: 2'); assert.equal(r.warnings.length, 1); assert.equal(r.warnings[0].line, 2);
r = C.yamlParse('key:value'); assert.match(r.warnings[0].msg, /space after/, JSON.stringify(r));
const bomb = 'a: &a [x,x,x,x,x,x,x,x,x]\n' + 'bcdefghij'.split('').map((c, k) => `${c}: &${c} [${Array(9).fill('*' + 'abcdefghij'[k]).join(',')}]`).join('\n');
assert.match(C.yamlParse(bomb).error, /billion/);
// dump round trips
const data = { name: 'x', n: 1, ok: true, nil: null, ver: '1.10', no: 'no', date: '2026-01-01', empty: '', list: [1, 'two', { k: 'v', l: [] }], nested: { a: { b: 'c' } }, text: 'a\nb\n', key: '- x', 'has space': 'y: z', o: {} };
const yml = C.yamlDump(data);
assert.deepEqual(Y(yml), data, yml);
assert.equal(C.yamlDump({ a: [[1, 2], [3]] }), 'a:\n  - - 1\n    - 2\n  - - 3\n');
assert.equal(C.yamlDump({ s: 'x\ny' }), 's: |-\n  x\n  y\n');
assert.equal(C.yamlDump([{ a: 1, b: 2 }]), '- a: 1\n  b: 2\n');
assert.equal(C.yamlDump('hi'), 'hi\n');
console.log('yaml ok');
// subnets
let s = C.subnetInfo('192.168.1.10/24');
const row = (x, k) => x.rows.find((q) => q[0] === k)[1];
assert.equal(row(s, 'Network'), '192.168.1.0/24'); assert.equal(row(s, 'Broadcast'), '192.168.1.255'); assert.equal(row(s, 'Usable hosts'), '254');
assert.equal(row(s, 'Type'), 'Private (RFC 1918)'); assert.equal(row(s, 'Wildcard mask'), '0.0.0.255');
assert.equal(row(C.subnetInfo('10.1.2.3 255.255.240.0'), 'Network'), '10.1.0.0/20');
assert.equal(row(C.subnetInfo('10.1.2.3 0.0.15.255'), 'Network'), '10.1.0.0/20');
assert.equal(row(C.subnetInfo('8.8.8.8'), 'Usable hosts'), '1'); assert.equal(row(C.subnetInfo('8.8.8.8'), 'Type'), 'Public');
assert.equal(row(C.subnetInfo('0.0.0.0/0'), 'Total addresses'), '4,294,967,296');
assert.equal(row(C.subnetInfo('1.2.3.4/31'), 'Usable hosts'), '2');
assert.match(C.subnetInfo('300.1.1.1/24').error, /0 to 255/);
assert.match(C.subnetInfo('1.1.1.1 255.0.255.0').error, /1s must all come first/);
s = C.subnetInfo('2001:db8:abcd:12::1/48');
assert.equal(row(s, 'Network'), '2001:db8:abcd::/48'); assert.equal(row(s, 'Type'), 'Documentation'); assert.equal(row(s, 'Total addresses'), '2^80');
assert.equal(row(s, 'Last address'), '2001:db8:abcd:ffff:ffff:ffff:ffff:ffff');
assert.equal(C.ip6Text(C.ip6Big('2001:0db8:0000:0000:0001:0000:0000:0001')), '2001:db8::1:0:0:1');
assert.equal(C.ip6Text(C.ip6Big('::ffff:192.0.2.1')), '::ffff:c000:201');
assert.equal(C.ip6Text(C.ip6Big('fe80::1%eth0')), 'fe80::1');
assert.equal(C.ip6Big('1::2::3'), null); assert.equal(C.ip6Big('12345::'), null);
assert.equal(row(C.subnetInfo('fe80::1/64'), 'Total addresses'), '18,446,744,073,709,551,616');
assert.match(row(C.subnetInfo('::1'), 'Reverse DNS'), /^1\.0\.0\..*ip6\.arpa$/);
let sp = C.subnetSplit(C.subnetInfo('10.0.0.0/24'), 26);
assert.equal(sp.count, 4); assert.deepEqual(sp.list[3], ['10.0.0.192/26', '10.0.0.192 – 10.0.0.255']);
sp = C.subnetSplit(C.subnetInfo('2001:db8::/32'), 48); assert.equal(sp.count, 65536n); assert.equal(sp.list.length, 256); assert.equal(sp.list[1][0], '2001:db8:1::/48');
console.log('subnets ok');
// chmod
assert.equal(C.chmodParse('755'), 0o755); assert.equal(C.chmodParse('chmod 0644 f'), 0o644); assert.equal(C.chmodParse('-rwxr-xr-x'), 0o755);
assert.equal(C.chmodParse('drwxrwxrwt'), 0o1777); assert.equal(C.chmodParse('-rwsr-xr-x'), 0o4755); assert.equal(C.chmodParse('rw-r--r--'), 0o644); assert.equal(C.chmodParse('888'), null);
let c = C.chmodInfo(0o755);
assert.deepEqual([c.octal, c.symbolic, c.ugo], ['755', 'rwxr-xr-x', 'u=rwx,g=rx,o=rx']);
assert.equal(c.words, 'Owner can read, write and run. Group can read and run. Others can read and run.');
assert.equal(C.chmodInfo(0o600).words, 'Owner can read and write. Group has no access. Others has no access.'.replace('Others has', 'Others have'));
c = C.chmodInfo(0o4777); assert.deepEqual([c.octal, c.symbolic], ['4777', 'rwsrwxrwx']); assert.equal(c.warnings.length, 2);
assert.equal(C.chmodInfo(0o1777).symbolic, 'rwxrwxrwt'); assert.equal(C.chmodInfo(0o4644).symbolic, 'rwSr--r--');
console.log('chmod ok');
// html, escape, http
assert.equal(C.htmlEncode(`<a href="x">Tom & 'Jé'</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jé&#39;&lt;/a&gt;');
assert.equal(C.htmlEncode('é😀', true), '&#xE9;&#x1F600;');
assert.equal(C.htmlEntityCount('&amp; &#39; &#x1F600; &nbsp; & x;'), 4);
const str = 'He said "it\'s" \\ ok\n\t`${x}`';
assert.equal(JSON.parse(C.ESCAPES.json[1](str)), str);
for (const k of ['json', 'sql', 'shell', 'csv', 'regex']) assert.equal(C.unescapeString(C.ESCAPES[k][1](str), k).out, str, k);
assert.equal(C.unescapeString(C.ESCAPES.template[1](str), 'json').out, str);
assert.equal(C.ESCAPES.shell[1]('simple-name.txt'), 'simple-name.txt');
assert.equal(C.ESCAPES.shell[1]("it's"), `'it'\\''s'`);
assert.equal(C.unescapeString(`"a\\u00e9\\x41\\u{1F600}\\0"`, 'json').out, 'aéA😀\0');
assert.match(C.unescapeString('\\u12', 'json').error, /four hex/);
assert.equal(C.unescapeString(`echo "a \\"b\\"" 'c'`, 'shell').out, 'echo a "b" c');
assert.ok(new RegExp(C.ESCAPES.regex[1]('a.b*(c)')).test('xa.b*(c)y'));
assert.equal(C.httpFind('404')[0][1], 'Not Found'); assert.equal(C.httpFind('4xx').every(([c]) => c >= 400 && c < 500), true);
assert.deepEqual(C.httpFind('rate limited').map(([c]) => c), [429]); assert.equal(C.httpFind('').length, C.HTTP_STATUS.length);
console.log('html, escape, http ok');
}
// JSONPath, JSON Schema, Compose, .env, TOML, XML, logs
{
const C = await import('../js/toolcore.js');
const store = { store: { books: [{ title: 'A', price: 8, tags: ['x'] }, { title: 'B', price: 12 }, { title: 'C', price: 30, tags: ['x', 'y'] }], bike: { price: 399 } } };
const jp = (q) => C.jsonPath(store, q).matches.map((m) => m.value);
assert.deepEqual(jp('$.store.books[*].title'), ['A', 'B', 'C']);
assert.deepEqual(jp('$.store.books[?(@.price < 20)].title'), ['A', 'B']);
assert.deepEqual(jp('$.store.books[?@.tags && @.price > 10].title'), ['C']);
assert.deepEqual(jp('$..price'), [8, 12, 30, 399]);
assert.deepEqual(jp('$.store.books[-1:].title'), ['C']);
assert.deepEqual(jp('$.store.books[::-1].title'), ['C', 'B', 'A']);
assert.deepEqual(jp("store.books[0,2]['title']"), ['A', 'C']);
assert.deepEqual(jp('$.store.books[?(@.title =~ /^b$/i)].price'), [12]);
assert.deepEqual(jp('$.store.books[?(@.tags.length > 1)].title'), ['C']);
assert.equal(C.jsonPath(store, '$.store.books[0].title').matches[0].path, '$.store.books[0].title');
assert.ok(C.jsonPath(store, '$.store[').error);
assert.ok(C.jsonPath(store, '$.a[?(@.b <)]').error);
const schema = { type: 'object', required: ['id', 'email'], additionalProperties: false, $defs: { role: { enum: ['admin', 'user'] } },
  properties: { id: { type: 'integer', minimum: 1 }, email: { type: 'string', format: 'email' }, role: { $ref: '#/$defs/role' }, tags: { type: 'array', items: { type: 'string' }, uniqueItems: true } } };
assert.deepEqual(C.jsonSchemaCheck(schema, { id: 1, email: 'a@b.co', role: 'user', tags: ['a'] }).errors, []);
const bad = C.jsonSchemaCheck(schema, { id: 0, email: 'nope', role: 'root', tags: ['a', 'a'], extra: 1 }).errors.map((e) => e.path + ' ' + e.msg);
assert.equal(bad.length, 5, bad.join('\n'));
assert.ok(bad.some((e) => e.startsWith('$.email Not a valid email')));
assert.ok(bad.some((e) => e.startsWith('$.id Should be 1 or more')));
assert.deepEqual(C.jsonSchemaCheck({ $ref: 'https://x.test/s.json' }, 1).skipped, ['https://x.test/s.json']);
assert.deepEqual(C.jsonSchemaCheck({ requird: ['a'] }, {}).unknown, ['requird']);
assert.equal(C.jsonSchemaCheck({ oneOf: [{ type: 'integer' }, { type: 'number' }] }, 1).errors.length, 1);
assert.equal(C.jsonSchemaCheck({ $ref: '#' }, 1).errors.length, 1); // a loop is reported, not a hang
const inf = C.jsonSchemaInfer([{ a: 1, b: 'x' }, { a: 2.5 }]);
assert.equal(inf.type, 'array'); assert.deepEqual(inf.items.required, ['a']); assert.equal(inf.items.properties.a.type, 'number');
assert.deepEqual(C.jsonSchemaCheck(inf, [{ a: 1, b: 'x' }, { a: 2.5 }]).errors, []);
const compose = `version: "3.8"
services:
  web:
    image: nginx
    ports:
      - "8080:80"
    depends_on: [dbb]
    restrat: always
  api:
    build: .
    ports: ["8080:3000"]
    volumes:
      - data:/var/lib
      - ./src:/app
  db:
    image: postgres:16
`;
const cr = C.composeCheck(compose), msgs = cr.problems.map((p) => p.level + ' ' + p.line + ' ' + p.msg);
assert.ok(msgs.some((m) => /^error 7 .*"dbb".*Did you mean db\?/.test(m)), msgs.join('\n'));
assert.ok(msgs.some((m) => /^error 8 .*"restrat".*Did you mean restart\?/.test(m)), msgs.join('\n'));
assert.ok(msgs.some((m) => /Host port 8080 is used by both "web" and "api"/.test(m)));
assert.ok(msgs.some((m) => /volume "data"/.test(m)));
assert.ok(msgs.some((m) => /^warn 1 "version" is obsolete/.test(m)));
assert.ok(msgs.some((m) => /nginx without a tag/.test(m)));
assert.equal(cr.services.length, 3);
assert.ok(C.composeCheck('services:\n  a:\n    image: x:1\n    depends_on: [b]\n  b:\n    image: x:1\n    depends_on: [a]\n').problems.some((p) => /circle: a → b → a/.test(p.msg)));
assert.deepEqual(C.composeCheck('services:\n  a:\n    image: x:1\n    ports: ["${P}:80"]\n').problems, []);
const env = C.envParse('# c\nexport A=1\nB = two words\nC="multi\nline" # note\nD=\'$A\'\nE=${A}${Z}\nA=3\nbad key=1\nF\nG=');
assert.deepEqual(env.vars.map((v) => v.key), ['A', 'B', 'C', 'D', 'E', 'A', 'G']);
assert.equal(env.vars[2].value, 'multi\nline'); assert.equal(env.vars[3].value, '$A');
const ep = env.problems.map((p) => p.level + ' ' + p.line);
assert.deepEqual(ep, ['warn 3', 'warn 3', 'warn 7', 'warn 8', 'error 9', 'error 10', 'note 11'], env.problems.map((p) => p.line + p.msg).join('\n'));
assert.equal(C.envAs(env.vars, 'shell').split('\n')[0], 'export A=3');
assert.ok(C.envAs(env.vars, 'docker').includes("-e 'B=two words'"));
assert.equal(JSON.parse(C.envAs(env.vars, 'json')).A, '3');
const toml = C.tomlParse(`title = "App" # c
[owner]
name = 'Tom'
dob = 1979-05-27T07:32:00-08:00
[db]
ports = [ 8000, 8001,
  8002 ]
max = 9_007_199_254_740_993
hex = 0xff
"quoted key".x = { a = 1, b = [true, false] }
[[fruit]]
name = "apple"
[fruit.color]
hue = "red"
[[fruit]]
name = """two
lines"""
`);
assert.equal(toml.error, undefined, toml.error + ' line ' + toml.line);
assert.equal(toml.value.owner.dob, '1979-05-27T07:32:00-08:00');
assert.deepEqual(toml.value.db.ports, [8000, 8001, 8002]);
assert.equal(toml.value.db.max, 9007199254740993n); assert.equal(toml.value.db.hex, 255);
assert.deepEqual(toml.value.db['quoted key'].x.b, [true, false]);
assert.equal(toml.value.fruit[0].color.hue, 'red'); assert.equal(toml.value.fruit[1].name, 'two\nlines');
assert.deepEqual(C.tomlParse(C.tomlDump(toml.value)).value, toml.value);
assert.equal(C.tomlParse('a = 1\na = 2').line, 2);
assert.equal(C.tomlParse('x = 012').line, 1);
assert.equal(C.tomlParse('[a]\nb = 1\n[a]').line, 3);
assert.ok(C.tomlParse('a = "x').error);
assert.equal(C.tomlParse('{"__proto__": 1}'.replace(/.*/, '"__proto__" = 1')).value.__proto__, 1);
assert.throws(() => C.tomlDump({ a: null }), /null/);
const xml = C.xmlParse('<?xml version="1.0"?>\n<root a="1 &amp; 2"><item id="1">One</item><item id="2"><b>x</b></item><!-- c --><e/></root>');
assert.equal(xml.error, undefined, xml.error);
assert.equal(C.xmlFormat(xml.nodes), '<?xml version="1.0"?>\n<root a="1 &amp; 2">\n  <item id="1">One</item>\n  <item id="2">\n    <b>x</b>\n  </item>\n  <!-- c -->\n  <e/>\n</root>');
assert.equal(C.xmlFormat(xml.nodes, '', true), '<?xml version="1.0"?><root a="1 &amp; 2"><item id="1">One</item><item id="2"><b>x</b></item><e/></root>');
assert.deepEqual(C.xmlToJson(xml.nodes), { root: { '@a': '1 & 2', item: [{ '@id': '1', '#text': 'One' }, { '@id': '2', b: 'x' }], e: '' } });
assert.deepEqual(C.xmlParse('<a>\n<b>\n</a>'), { error: "</a> doesn't match <b> from line 2.", line: 3 });
assert.equal(C.xmlParse('<a>x & y</a>').error, 'A bare & must be written as &amp;.');
assert.equal(C.xmlParse('<a/><b/>').error, 'XML allows one root element, and <b> is a second one.');
assert.equal(C.xmlParse('<a x=1/>').error, 'The value of x needs quotes.');
assert.equal(C.xmlParse('<a>\n<b>').line, 2);
const log = C.logAnalyze(`2026-12-18T10:00:00Z INFO server started on :8080
2026-12-18T10:00:05Z ERROR db timeout after 3000 ms
java.lang.Exception: boom
    at A.b(A.java:1)
2026-12-18T10:00:09Z ERROR db timeout after 5000 ms
{"level":"warn","msg":"slow request","time":1797602400}
[debug] cache miss
plain line`);
assert.deepEqual(log.counts, { error: 2, warn: 1, info: 1, debug: 1, other: 1 }); // the exception line joins the error above it
assert.equal(log.entries[1].text.split('\n').length, 3);
const py = C.logAnalyze('2026-01-01T00:00:00Z ERROR boom\nTraceback (most recent call last):\n  File "a.py"\nValueError: bad');
assert.equal(py.entries.length, 1);
assert.equal(log.top[0].count, 2); assert.equal(log.top[0].shape, 'ERROR db timeout after <n> ms');
assert.equal(log.first, '2026-12-18T10:00:00Z');
console.log('jsonpath, schema, compose, env, toml, xml, logs ok');
}
{
const C = await import('../js/toolcore.js');
// bcrypt: OpenWall test vector, round trip, info
assert.equal(C.bcryptVerify('U*U', '$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW').match, true);
const bh = C.bcryptHash('pässwörd', 4);
assert.match(bh.hash, /^\$2b\$04\$.{53}$/);
assert.equal(C.bcryptVerify('pässwörd', bh.hash).match, true);
assert.equal(C.bcryptVerify('password', bh.hash).match, false);
assert.equal(C.bcryptInfo(bh.hash).cost, 4);
assert.ok(C.bcryptInfo('nope').error);
assert.equal(C.bcryptHash('x'.repeat(73), 4).long, true);
// QR: size follows version; too much text is an error
const q = C.qrEncode('https://devshire.in/tools/qr-code', 'M');
assert.equal(q.version, 3); assert.equal(q.size, 29); assert.equal(q.rows.length, 29);
assert.ok(C.qrEncode('x'.repeat(3000), 'H').error);
assert.equal(C.wifiQr({ ssid: 'a;b', pass: 'p:q', auth: 'WPA', hidden: false }), String.raw`WIFI:T:WPA;S:a\;b;P:p\:q;;`);
// JSON to code
const jc = C.jsonToCode('{"user_id":1,"tags":["a"],"meta":{"ok":true}}', 'go', 'Root');
assert.match(jc.code, /UserID +int64 +`json:"user_id"`/); assert.match(jc.code, /type Meta struct/); assert.equal(jc.types, 2);
assert.ok(C.jsonToCode('42', 'go').error);
// lines
const lr = C.linesRun('b\na\n\nB\na', { sort: 'az', unique: true, icase: true, trim: true, empty: true });
assert.equal(lr.text, 'a\nb'); assert.equal(lr.repeats, 2);
assert.equal(C.linesRun('10\n9\n100', { sort: 'num' }).text, '9\n10\n100');
// fake data is repeatable per seed
const sp = C.fakeSpec('id\nemail\nplan: free|pro\nwhen: date');
assert.equal(sp.fields.length, 4); assert.equal(sp.problems.length, 0);
assert.deepEqual(C.fakeRows(sp.fields, 5, 7), C.fakeRows(sp.fields, 5, 7));
assert.notDeepEqual(C.fakeRows(sp.fields, 5, 7), C.fakeRows(sp.fields, 5, 8));
assert.match(C.fakeAs(C.fakeRows(sp.fields, 1, 1), 'sql', 'users'), /^INSERT INTO users \(id, email, plan, "when"\)/);
// hidden characters
const hs = C.hiddenScan('a​b pаy Привет‮');
assert.deepEqual(hs.map((f) => f.code).sort(), ['U+0430', 'U+200B', 'U+202E']);
assert.equal(C.hiddenClean('a​b c'), 'ab c');
// contrast fix reaches the target
const fx = C.contrastFix({ r: 136, g: 136, b: 136 }, { r: 255, g: 255, b: 255 }, 4.5);
assert.ok(C.contrast(fx, { r: 255, g: 255, b: 255 }) >= 4.5); assert.equal(C.hex6(fx), '#767676');
console.log('bcrypt, qr, json-code, lines, fake data, hidden chars, contrast ok');
}

// 5.4: user agent, semver, Markdown table, CSS units, hex
{
const C = await import('../js/toolcore.js');
let u = C.uaParse('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.2210.91');
assert.deepEqual([u.browser, u.version, u.engine, u.os, u.osVersion, u.device, u.cpu, u.frozen], ['Edge', '120.0.2210.91', 'Blink', 'Windows', '10 or 11', 'Desktop', 'x86, 64-bit', true]);
u = C.uaParse('Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1');
assert.deepEqual([u.browser, u.os, u.osVersion, u.device, u.engine], ['Safari', 'iOS', '17.1', 'Mobile', 'WebKit']);
u = C.uaParse('Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36');
assert.deepEqual([u.browser, u.os, u.model, u.device], ['Samsung Internet', 'Android', 'SM-S918B', 'Mobile']);
u = C.uaParse('Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0');
assert.deepEqual([u.browser, u.engine, u.os], ['Firefox', 'Gecko', 'Ubuntu']);
u = C.uaParse('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
assert.deepEqual([u.bot, u.device], ['Googlebot 2.1', 'Bot']);
// semver: npm range rules
const ok = (v, r) => C.svSatisfies(C.svParse(v), C.svRange(r));
for (const [v, r] of [['1.9.9', '^1.2.3'], ['0.2.9', '^0.2.3'], ['0.0.3', '^0.0.3'], ['1.2.9', '~1.2.3'], ['1.5.0', '1.x'], ['2.3.4', '1.2.3 - 2.3'], ['3.1.0', '<2 || >=3'], ['1.2.3-beta.3', '^1.2.3-beta.2'], ['1.3.0', '>1.2'], ['5.0.0', '*'], ['1.2.0', '>= 1.2']])
  assert.ok(ok(v, r), `${v} should match ${r}`);
for (const [v, r] of [['2.0.0', '^1.2.3'], ['0.3.0', '^0.2.3'], ['0.0.4', '^0.0.3'], ['1.3.0', '~1.2.3'], ['2.4.0', '1.2.3 - 2.3'], ['1.3.0-beta', '^1.2.3-beta.2'], ['2.0.0-rc.1', '^1.0.0'], ['1.2.5', '>1.2'], ['1.1.9', '<1.2 >1.1.9']])
  assert.ok(!ok(v, r), `${v} should not match ${r}`);
assert.deepEqual(['1.0.0', '1.0.0-rc.1', '1.0.0-alpha', '1.0.0-alpha.1', '0.9.0'].map(C.svParse).sort(C.svCompare).map(C.svText), ['0.9.0', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-rc.1', '1.0.0']);
assert.equal(C.svExplain(C.svRange('^1.2 || ~0.3')), '>=1.2.0 <2.0.0  or  >=0.3.0 <0.4.0');
assert.throws(() => C.svRange('^1.a'));
// Markdown table: auto right-aligns numbers, escapes pipes, round-trips
const md = C.mdTable([['name', 'qty'], ['a|b', '12'], ['c', '3']]);
assert.equal(md, '| name | qty |\n| ---- | --: |\n| a\\|b |  12 |\n| c    |   3 |');
const back = C.mdRows(md);
assert.equal(back.from, 'Markdown'); assert.deepEqual(back.rows[1], ['a|b', '12']); assert.deepEqual(back.align, ['', 'r']);
assert.deepEqual(C.mdRows('[{"a":1,"b":{"c":2}},{"a":3}]').rows, [['a', 'b'], ['1', '{"c":2}'], ['3', '']]);
assert.equal(C.mdRows('x\ty\n1\t2').from, 'TSV');
assert.equal(C.csvFromRows([['a,b', 'c"d']]), '"a,b","c""d"');
// CSS units and clamp
const cfg = { root: 16, parent: 20, vw: 1440, vh: 900 };
const all = Object.fromEntries(C.cssAll(C.cssLen('24px'), cfg));
assert.equal(all.rem, '1.5rem'); assert.equal(all.em, '1.2em'); assert.equal(all.pt, '18pt'); assert.equal(all.vw, '1.6667vw');
assert.equal(C.cssAll(C.cssLen('2rem'), cfg)[0][1], '32px');
const cl = C.cssClamp(16, 24, 320, 1280);
assert.equal(cl.css, 'clamp(1rem, 0.8333vw + 0.8333rem, 1.5rem)'); assert.equal(cl.at(800), 20);
assert.ok(C.cssClamp(16, 24, 800, 800).error);
// hex
const bytes = new TextEncoder().encode('Hi!\n');
assert.equal(C.hexDump(bytes), '00000000  ' + '48 69 21 0a'.padEnd(47) + '  |Hi!.|');
assert.equal(C.hexAs(bytes, 'escaped'), '\\x48\\x69\\x21\\x0a'); assert.equal(C.hexAs(bytes, 'base64'), 'SGkhCg==');
assert.deepEqual(C.hexParse(C.hexAs(bytes, 'c')), bytes); assert.equal(C.hexParse('abc'), null);
console.log('user agent, semver, markdown table, css units, hex ok');
}

// 5.5 tools
{
  assert.equal(cssF55('a,b{color:red;margin:0}'), 'a,\nb {\n  color: red;\n  margin: 0;\n}\n');
  assert.equal(cssM55('a , b  :hover { color: red ; background: url( "x;y" ) ; }'), 'a,b :hover{color:red;background:url("x;y")}');
  assert.equal(cssM55('.a{width:calc(1px + 2px) !important}/*! keep */'), '.a{width:calc(1px + 2px)!important}/*! keep */');
  assert.equal(htmlF55('<ul><li>One</li><li>Two <b>x</b></li></ul>'), '<ul>\n  <li>One</li>\n  <li>Two <b>x</b></li>\n</ul>\n');
  assert.equal(htmlM55('<div>\n  <p>Hi  <b>you</b> there</p>\n  <!-- x -->\n</div>'), '<div><p>Hi <b>you</b> there</p></div>');
  assert.ok(htmlF55('<pre>  a\n b</pre>').includes('<pre>  a\n b</pre>'));
  const j = h2j55('<label class="a" for="x" style="font-size: 12px; --v: 1">{n}</label><br>');
  assert.equal(j.jsx, `<>\n  <label className="a" htmlFor="x" style={{ fontSize: '12px', '--v': 1 }}>{'{'}n{'}'}</label><br />\n</>`);
  assert.ok(h2j55('<svg stroke-width="2"></svg>', { component: 'my-icon', props: true }).jsx.startsWith('export default function MyIcon(props) {'));
  const o = svgO55('<?xml version="1.0"?><!-- c --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="i" id="s"><g></g><path id="p" d="M 1.23456,2.5 L 10.1111 , -5.5" onclick="x()" inkscape:label="L"/><script>alert(1)</script></svg>');
  assert.equal(o.svg, '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1.23 2.5L10.11-5.5"/></svg>');
  assert.deepEqual(o.removed, { comments: 1, editor: 2, scripts: 1, handlers: 1, ids: 2 });
  assert.ok(svgO55('<div></div>').error);
  assert.equal(svgU55('<svg a="1#"/>'), "data:image/svg+xml,%3Csvg a='1%23'/%3E");
  assert.equal(grad55({ type: 'conic', angle: 90, stops: [{ color: '#fff', at: 100 }, { color: '#000', at: 0 }] }), 'conic-gradient(from 90deg, #000 0%, #fff 100%)');
  assert.equal(shad55([{ x: 0, y: 4, blur: 8, spread: 0, color: '#000' }, { inset: true, x: 1, y: 1, blur: 0, spread: 2, color: '#fff' }]), '0 4px 8px #000, inset 1px 1px 0 2px #fff');
  const gi = gi55(['node', 'vite', 'macos']);
  assert.equal(gi.split('\n').filter((l) => l === 'dist/').length, 1);
  assert.ok(gi.startsWith('# Node\nnode_modules/') && gi.includes('# macOS\n.DS_Store'));
  const key = new TextEncoder().encode('12345678901234567890');
  assert.equal(b32e55(key), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.deepEqual(b32d55('gezd gnbv gy3t qojq gezd gnbv gy3t qojq'), key);
  assert.throws(() => b32d55('abc1'), /A–Z/);
  assert.equal(await hotp55(key, 1, 8), '94287082'); // RFC 6238 test vectors
  assert.equal(await hotp55(key, Math.floor(1111111109 / 30), 8), '07081804');
  assert.equal(await hotp55(new TextEncoder().encode('12345678901234567890123456789012'), 1, 8, 'SHA-256'), '46119246');
  const u = otpU55({ secret: 'JBSWY3DPEHPK3PXP', issuer: 'Acme Co', account: 'a@b.c', digits: 8 });
  assert.deepEqual(otpP55(u), { secret: 'JBSWY3DPEHPK3PXP', issuer: 'Acme Co', account: 'a@b.c', digits: 8, period: 30, algo: 'SHA-1' });
  assert.ok(otpP55('otpauth://hotp/x?secret=A').error);
  const enc = await aesE55('héllo ✓', 'pw', 1000);
  assert.notEqual(enc, await aesE55('héllo ✓', 'pw', 1000));
  assert.equal(await aesD55(enc, 'pw', 1000), 'héllo ✓');
  await assert.rejects(aesD55(enc, 'bad', 1000), /Wrong password/);
  await assert.rejects(aesD55('aGVsbG8=', 'pw', 1000), /not text encrypted here/);
  console.log('5.5 tools ok');
}

// 5.6 tools
{
  assert.equal(jsF56('function f(a,b){return a+b}'), 'function f(a, b) {\n  return a + b\n}\n');
  assert.equal(jsM56('const a = 1; // c\nlet s = `x ${a}`;'), 'const a=1;let s=`x ${a}`;');
  const w = lor56({ count: 5, unit: 'words', rand: () => 0.5 });
  assert.equal(w.replace(/\.$/, '').split(' ').length, 5);
  assert.equal(slug56('Héllo & World!'), 'hello-and-world');
  assert.equal(slug56('Crème brûlée', { sep: '_' }), 'creme_brulee');
  const tags = mt56({ title: 'T "x"', desc: 'D', url: 'https://e.com/', type: 'website' });
  assert.ok(tags.includes('&quot;x&quot;') && !tags.includes('"x"'));
  const c = csp56("default-src 'self'; script-src 'unsafe-inline' *");
  assert.equal(c.directives.length, 2);
  assert.ok(c.findings.some((f) => f.level === 'bad' && f.directive === 'script-src'));
  const d = dk56('docker run -d --name web -p 8080:80 -e A=1 -v ./d:/data nginx:1.27');
  assert.equal(d.count, 1);
  assert.ok(d.yaml.includes('image: nginx:1.27') && d.yaml.includes('"8080:80"') && d.yaml.includes('./d:/data'));
  assert.deepEqual(bz56('ease-in-out'), [0.42, 0, 0.58, 1]);
  assert.deepEqual(bz56('cubic-bezier(.1, .2, .3, .4)'), [0.1, 0.2, 0.3, 0.4]);
  assert.equal(bz56('nope'), null);
  for (const [k, , enc] of tc56) {
    if (['nato', 'morse', 'rot13', 'roman'].includes(k)) continue;
    assert.equal(td56(enc('héllo ✓')).text, 'héllo ✓', k);
  }
  assert.equal(td56('... --- ...').text, 'sos');
  assert.equal(td56('XIV').text, '14');
  const har = JSON.stringify({ log: { entries: [{ startedDateTime: '2026-01-01T00:00:00Z', time: 10, request: { method: 'GET', url: 'https://a.com/x?token=abc&q=1', headers: [{ name: 'Authorization', value: 'Bearer s3cr3t' }], cookies: [] }, response: { status: 500, headers: [{ name: 'Set-Cookie', value: 'sid=zz9' }], content: { size: 10, mimeType: 'text/html' } } }] } });
  const h = hp56(har);
  assert.equal(h.entries.length, 1); assert.equal(h.entries[0].status, 500); assert.equal(h.entries[0].kind, 'doc');
  assert.equal(hs56(h.entries).length, 2);
  assert.ok(hp56('{"x":1}').error);
  const clean = hr56(har);
  assert.ok(!clean.includes('s3cr3t') && !clean.includes('zz9') && !clean.includes('token=abc') && clean.includes('q=1'));
  assert.equal(ba56('user', 'pa:ss'), 'Basic dXNlcjpwYTpzcw==');
  assert.deepEqual(bar56('Authorization: Basic dXNlcjpwYTpzcw=='), { user: 'user', pass: 'pa:ss' });
  assert.equal(hh56('Content-Type: text/html\nX-Frame-Options: DENY').list.length, 2);
  const pal = pb56([{ name: 'brand', value: '#34c77b' }]);
  assert.equal(pal[0].shades.length, 11);
  assert.ok(pal[0].shades.some((x) => x.self && x.hex === '#34c77b'));
  const ico = ico56([{ size: 16, bytes: new Uint8Array([1, 2, 3]) }, { size: 256, bytes: new Uint8Array([4]) }]);
  assert.deepEqual([...ico.slice(0, 6)], [0, 0, 1, 0, 2, 0]);
  assert.equal(ico.length, 6 + 32 + 4); assert.equal(ico[22], 0);
  const z = new Uint8Array(await zip56([{ name: 'a.txt', bytes: new TextEncoder().encode('hello') }]).arrayBuffer());
  assert.deepEqual([...z.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  assert.equal(new DataView(z.buffer).getUint32(14, true), 0x3610a686);
  const cut = jsonParse('[{"a": [1, 2]');
  assert.match(cut.error, /ends too early/); assert.equal(cut.col, 14);
  assert.doesNotMatch(jsonParse('{"a" 1}').error, /ends too early/);
  console.log('5.6 tools ok');
}
