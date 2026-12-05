// Run: node web/test/tools.test.mjs
import assert from 'node:assert/strict';
import { jsonFormat, b64encode, b64decode, urlEncode, urlDecode, urlParts, jwtDecode, parseTime, relative } from '../js/toolcore.js';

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
assert.deepEqual(splitWords('HTTPServer_userID-name value'), ['HTTP', 'Server', 'user', 'ID', 'name', 'value']);
assert.equal(convertCase('hello world\nuser_id', 'camel'), 'helloWorld\nuserId');
assert.equal(convertCase('helloWorld', 'constant'), 'HELLO_WORLD');
assert.equal(convertCase('my-var name', 'title'), 'My Var Name');
const st = textStats("Hello world. It's a test!\n\nSecond para here");
assert.deepEqual([st.words, st.sentences, st.paragraphs, st.lines], [8, 3, 2, 3]);
assert.equal(textStats('').words, 0);
assert.equal(mdToHtml('# Hi *there*'), '<h1>Hi <em>there</em></h1>');
assert.equal(mdToHtml('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
assert.equal(mdToHtml('[x](javascript:alert(1))').includes('href'), false);
assert.ok(mdToHtml('[x](https://a.com/?a=1&b=2)').includes('href="https://a.com/?a=1&amp;b=2"'));
assert.equal(mdToHtml('[x](" onmouseover=alert(1))').includes('onmouseover="'), false);
assert.equal(mdToHtml('- a\n- [x] **b**'), '<ul><li>a</li><li><input type="checkbox" disabled checked> <strong>b</strong></li></ul>');
assert.equal(mdToHtml('```js\nif (a<b) {}\n```'), '<pre><code class="lang-js">if (a&lt;b) {}</code></pre>');
assert.equal(mdToHtml('`*x*` and snake_case_name'), '<p><code>*x*</code> and snake_case_name</p>');
assert.ok(mdToHtml('| a | b |\n|---|---|\n| 1 | 2 |').includes('<th>a</th>'));
assert.ok(mdToHtml('> quote <b>').startsWith('<blockquote><p>quote &lt;b&gt;'));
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
assert.deepEqual(cronNext(c.fields, Date.UTC(2026, 11, 4, 17, 50), 2, true).map((d) => d.toISOString()), ['2026-12-07T09:00:00.000Z', '2026-12-07T09:15:00.000Z']);
c = cronParse('0 9 1 * MON'); // both day fields set: either matches
assert.equal(cronNext(c.fields, Date.UTC(2026, 11, 1, 10), 1, true)[0].toISOString(), '2026-12-07T09:00:00.000Z');
assert.equal(cronParse('@daily /bin/backup --all').command, '/bin/backup --all');
assert.equal(cronParse('0 8,18 * * 7').text, 'At 08:00 and 18:00 on Sunday.');
assert.deepEqual(cronNext(cronParse('0 0 30 2 *').fields, 0, 1, true), []);
assert.throws(() => cronParse('60 * * * *'), /0–59/);
assert.throws(() => cronParse('0 */5 * * * *'), /Quartz/);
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

  assert.equal(sqlFormat("select a, count(*) from t where x = 'a, b' and y between 1 and 2 group by a"),
    "SELECT\n  a,\n  COUNT(*)\nFROM\n  t\nWHERE\n  x = 'a, b'\n  AND y BETWEEN 1 AND 2\nGROUP BY\n  a");
  assert.equal(sqlFormat('select * from a where id in (select id from b)'), 'SELECT\n  *\nFROM\n  a\nWHERE\n  id IN (\n    SELECT\n      id\n    FROM\n      b\n  )');
  assert.equal(sqlFormat('SELECT a FROM t LEFT OUTER JOIN u ON u.id = t.id', { kw: 'lower', indent: 4 }), 'select\n    a\nfrom\n    t\n    left outer join u on u.id = t.id');
  assert.equal(sqlFormat('select a,\n  b -- note\nfrom t', { minify: true }), 'SELECT a, b /* note */ FROM t');
  assert.equal(sqlFormat('insert into t (a, b) values (1, -2)'), 'INSERT INTO\n  t (a, b)\nVALUES\n  (1, -2)');
  assert.equal(sqlFormat('select x::int, :id from "Select"'), 'SELECT\n  x::int,\n  :id\nFROM\n  "Select"');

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
