import assert from "node:assert/strict";
import test from "node:test";
import { getColorOver } from "./getColorOver";

test("an opaque color hides what is behind it", () => {
  assert.equal(
    getColorOver({ color: "#336699", behind: "#ffffff" }),
    "#336699",
  );
});

test("a color's own alpha lets its background through", () => {
  assert.equal(
    getColorOver({ color: "rgba(0, 0, 0, 0.5)", behind: "#ffffff" }),
    "#808080",
  );
});

test("the opacity multiplies the color's own alpha", () => {
  assert.equal(
    getColorOver({
      color: "rgba(0, 0, 0, 0.5)",
      behind: "#ffffff",
      opacity: 0.5,
    }),
    "#bfbfbf",
  );
});

test("a color at no opacity leaves its background as it is", () => {
  assert.equal(
    getColorOver({ color: "#ff0000", behind: "#0a0b0c", opacity: 0 }),
    "#0a0b0c",
  );
});
