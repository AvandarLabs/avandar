import { registerHooks } from "node:module";

// Loaded with `--import` into a test's showcase server, so that server serves
// the site already on disk. The shipped server has no switch for this. If the
// hook ever stops matching, the server builds as usual.
const WATCHER = new URL("../watchShowcase.ts", import.meta.url).href;

registerHooks({
  load: (url, context, nextLoad) => {
    return url === WATCHER
      ? {
          format: "module",
          shortCircuit: true,
          source: `
export async function watchShowcase(onBuilt) {
  console.log("Serving the cached showcase build");
  await onBuilt();
  return { dispose: async () => {} };
}`,
        }
      : nextLoad(url, context);
  },
});
