// Runs the regex tester's match off the page, so a pattern that never finishes can be stopped (tools.js ends this worker).
import { regexRun } from './toolcore.js';

onmessage = ({ data }) => postMessage(regexRun(...data));
