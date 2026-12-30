/**
 * Replaces the unstamped sentinel in the shared edge-function build identity
 * module under `root` with a validated clean 40-hex commit SHA and verifies
 * the written file no longer contains the sentinel. Use during deployment
 * packaging immediately before bundling edge functions.
 */
export function stampFunctions(root: string, buildId: string): void;
