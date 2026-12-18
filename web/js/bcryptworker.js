// bcrypt is slow on purpose (cost 12 is about half a second), so it runs here, off the page. Nothing is stored or sent.
import { bcryptHash, bcryptVerify } from './toolcore.js';

onmessage = ({ data: [op, pass, x] }) => postMessage(op === 'hash' ? bcryptHash(pass, x) : bcryptVerify(pass, x));
