// Formats big JSON off the page, so typing and scrolling stay smooth (tools.js sends text over 1 MB here).
import { jsonView } from './toolcore.js';

onmessage = ({ data }) => { const { value, ...r } = jsonView(...data); postMessage(r); };
