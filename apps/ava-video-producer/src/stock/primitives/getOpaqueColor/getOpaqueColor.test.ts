import assert from "node:assert/strict";
import test from "node:test";
import { getOpaqueColor } from "./getOpaqueColor";

test("an opaque color stays exactly as the theme wrote it", () => {
  assert.equal(
    getOpaqueColor({ color: "rgb(10, 20, 30)", behind: "#ffffff" }),
    "rgb(10, 20, 30)",
  );
});

test("a transparent color is mixed with the color behind it", () => {
  assert.equal(
    getOpaqueColor({ color: "rgba(0, 0, 0, 0.5)", behind: "#ffffff" }),
    "#808080",
  );
});

test("an opacity mixes an opaque color with the color behind it", () => {
  assert.equal(
    getOpaqueColor({ color: "#000000", behind: "#ffffff", opacity: 0.5 }),
    "#808080",
  );
});
