import { builtinEnvironments } from "vitest/environments";

// Disable `@testing-library/react`'s module-load auto-cleanup hooks before any
// test imports it: under `isolate: false`, RTL's one-shot `afterAll` clears
// `IS_REACT_ACT_ENVIRONMENT` after the first file and never restores it for
// subsequent files in the same worker. `tests/vitest.dom.shared.setup.ts`
// registers per-file `beforeEach`/`afterEach` hooks instead.
process.env.RTL_SKIP_AUTO_CLEANUP = "1";

let isEnvironmentInitialized = false;

/**
 * Custom Vitest environment for non-isolated pure DOM tests.
 *
 * Reuses a single `happy-dom` window per worker across test files so cached
 * `@testing-library/dom` `screen` queries always point at the active
 * `document.body` instead of a torn-down instance from an earlier file.
 */
export default {
  name: "reusable-happy-dom",
  transformMode: "web",
  /** Installs Happy DOM globals and restores them after the suite. */
  async setup(globalObject, options) {
    if (!isEnvironmentInitialized) {
      await builtinEnvironments["happy-dom"].setup(globalObject, options);
      isEnvironmentInitialized = true;
    }

    return {
      teardown() {
        try {
          globalObject.document.body.innerHTML = "";
        } catch {
          // Ignore teardown errors if the document was already cleared.
        }
        try {
          globalObject.localStorage?.clear();
        } catch {
          // Ignore storage teardown errors.
        }
        try {
          globalObject.sessionStorage?.clear();
        } catch {
          // Ignore storage teardown errors.
        }
        try {
          globalObject.window?.history?.replaceState(null, "", "/");
        } catch {
          // Ignore history reset errors.
        }
      },
    };
  },
};
