/**
 * Browser module entry loaded by `desktop.html` to start the desktop handshake
 * without creating import-time side effects inside `bootstrap.ts`.
 */

import { startDesktop } from "./bootstrap";

void startDesktop();
