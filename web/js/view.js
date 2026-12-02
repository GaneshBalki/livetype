import { showReplay } from './replay.js';
import { parseCode } from './code.js';
import { $, roomId, connect, makeEditor, makeToolbar, makeRail, bindDownloads, floatReaction, renderQuestions, render as renderHtml, toast, copy, setStatus, plural } from './common.js';

const storageKey = `livetype:${roomId}`;
const pre = $('text');
const textarea = $('editor');
makeRail('view');

let viewerId = load();
let connected = false;
let ended = false;
let hostOnline = true;
let writer = null;
let request = 'none'; // none | form | pending | denied
let handUp = false;
let myOpen = new Set(); // IDs of this viewer's unanswered questions

const conn = connect({
  hello: () => ({ type: 'hello', role: 'viewer', viewerId }),
  onMessage,
  onStatus(state, reason) {
    connected = state === 'live';
    if (state === 'ended') {
      ended = true;
      textarea.contentEditable = false;
      $('ended').textContent = reason;
      $('ended').hidden = false;
    }
    render();
  },
});
const editor = makeEditor(textarea, conn, () => toast('Text is over 200 KB. Changes are not being sent.'));
const toolbar = makeToolbar(textarea, editor);
textarea.before(toolbar.el);
// While writing, the reading actions (copy, replay, download) join the toolbar row, so there is one bar, not two.
const head = document.querySelector('.doc-head');
const actions = document.createElement('span');
actions.className = 'tool-actions';
const reading = [$('copy-all'), $('replay-btn'), head.querySelector('.download')];

function onMessage(m) {
  switch (m.type) {
    case 'welcome':
      viewerId = m.viewerId;
      save(viewerId);
      sendName();
      editor.welcome(m.text, m.role === 'writer');
      showText(m.text);
      request = 'none'; // a pending request is re-announced right after welcome
      hostOnline = m.hostOnline;
      writer = m.writer;
      showCount(m.viewerCount);
      break;
    case 'snapshot':
      editor.snapshot(m.text);
      showText(m.text);
      writer = m.writer;
      break;
    case 'role':
      editor.setWritable(m.role === 'writer');
      showText(editor.text);
      request = 'none';
      if (m.reason) toast(m.reason);
      break;
    case 'request_state':
      request = m.state;
      break;
    case 'presence':
      hostOnline = m.hostOnline;
      showCount(m.viewerCount);
      break;
    case 'history':
      showReplay(m);
      break;
    case 'reaction':
      floatReaction(m.emoji);
      break;
    case 'hand':
      handUp = m.up;
      break;
    case 'questions':
      // Unanswered questions in the list are this viewer's own, so one that now has an answer is theirs.
      if (m.list.some((q) => q.answer && myOpen.has(q.id))) toast('The host answered your question.');
      myOpen = new Set(m.list.filter((q) => !q.answer).map((q) => q.id));
      renderQuestions($('questions'), m.list);
      $('no-questions').hidden = m.list.length > 0;
      break;
    case 'error':
      if (m.code !== 'not_writer') toast(m.message); // not_writer only happens in a hand-over race
      break;
  }
  render();
}

function render() {
  const writing = editor.writable && !ended;
  pre.hidden = writing;
  textarea.hidden = !writing;
  toolbar.el.hidden = !writing;
  if (writing !== (actions.parentNode === toolbar.el)) {
    if (writing) { actions.append(...reading); toolbar.el.append(actions); } else { head.append(...reading); actions.remove(); }
  }
  head.hidden = writing;
  $('write-note').textContent = writing
    ? 'You have the pen. Type in the document, and press Stop writing when you are done.'
    : 'Ask the host for the pen. When they approve, you can type in the document.';
  toolbar.setEnabled(writing);

  if (ended) setStatus('ended', 'Ended');
  else if (!connected) setStatus('waiting', 'Reconnecting…');
  else if (!hostOnline) setStatus('offline', 'Host offline');
  else setStatus('live', 'Live');

  if (writing) $('writer-info').textContent = 'You are writing';
  else $('writer-info').textContent = writer ? `${writer.name} is writing` : '';

  $('controls').disabled = !connected;
  $('controls').hidden = ended;
  $('interact').disabled = !connected;
  $('interact').hidden = ended;
  $('hand-btn').setAttribute('aria-pressed', handUp);
  $('hand-label').textContent = handUp ? 'Lower hand' : 'Raise hand';
  $('request-btn').hidden = writing || !(request === 'none' || request === 'denied');
  $('denied').hidden = writing || request !== 'denied';
  $('waiting').hidden = writing || request !== 'pending';
  $('stop-writing').hidden = !writing;
}

function showText(text) {
  if (editor.writable) return;
  renderHtml(pre, text);
  if ($('autoscroll').checked) pre.scrollTop = pre.scrollHeight;
}

function showCount(n) {
  $('viewer-count').textContent = plural(n, 'viewer');
}

$('request-btn').addEventListener('click', () => {
  if (!$('name').value.trim()) {
    toast('Add your name first, so the host knows who is asking.');
    $('name').focus();
    return;
  }
  conn.send({ type: 'request_write', name: $('name').value });
});
$('cancel-request').addEventListener('click', () => conn.send({ type: 'cancel_request' }));
$('stop-writing').addEventListener('click', () => {
  editor.flush();
  conn.send({ type: 'release_write' });
});

$('copy-all').addEventListener('click', () => copy(parseCode(editor.text)?.code ?? (editor.writable ? textarea : pre).innerText));
bindDownloads(() => (editor.writable ? textarea : pre).innerHTML, editor);

for (const b of document.querySelectorAll('[data-emoji]')) {
  b.addEventListener('click', () => conn.send({ type: 'react', emoji: b.dataset.emoji }));
}
$('replay-btn').addEventListener('click', () => conn.send({ type: 'history' }));
$('hand-btn').addEventListener('click', () => conn.send({ type: 'hand', up: !handUp }));
// One name for questions, write requests and the host's "Watching" list.
const nameKey = 'livetype:name';
const sendName = () => $('name').value.trim() && conn.send({ type: 'name', name: $('name').value });
$('name').addEventListener('change', (e) => {
  try { localStorage.setItem(nameKey, e.target.value); } catch { /* storage blocked: the name lasts this visit */ }
  sendName();
});
try { $('name').value = localStorage.getItem(nameKey) || ''; } catch { /* see above */ }

$('ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (conn.send({ type: 'ask', name: $('name').value, text: $('ask-text').value })) $('ask-text').value = '';
});
$('autoscroll').addEventListener('change', (e) => {
  if (e.target.checked) pre.scrollTop = pre.scrollHeight;
});
$('font-size').addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--text-size', `${e.target.value}px`);
});

// localStorage can be unavailable (private mode, blocked storage); the
// server then just issues a new ID on each visit.
function load() {
  try { return localStorage.getItem(storageKey) || ''; } catch { return ''; }
}
function save(id) {
  try { localStorage.setItem(storageKey, id); } catch { /* see load */ }
}
