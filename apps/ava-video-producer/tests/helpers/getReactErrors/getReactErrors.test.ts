import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getReactErrors } from "./getReactErrors";

function _draw(keys: ReadonlyArray<string | undefined>): string {
  return renderToStaticMarkup(
    createElement(
      "ul",
      {},
      keys.map((key) => {
        return createElement("li", { key });
      }),
    ),
  );
}

test("React's complaints about a drawing are listed, and only those", () => {
  const report = console.error;
  assert.deepEqual(
    getReactErrors(() => {
      _draw(["one", "two"]);
    }),
    [],
  );
  const errors = getReactErrors(() => {
    _draw([undefined, undefined]);
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /unique "key" prop/);
  assert.equal(console.error, report);
});

test("the production build cannot pass for a drawing without errors", () => {
  const { status, stderr } = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--eval",
      `import(${JSON.stringify(import.meta.resolve("./getReactErrors.ts"))})
        .then(({ getReactErrors }) => getReactErrors(() => {}));`,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_ENV: "production" } },
  );
  assert.notEqual(status, 0);
  assert.match(stderr, /Only React's development build/);
});
