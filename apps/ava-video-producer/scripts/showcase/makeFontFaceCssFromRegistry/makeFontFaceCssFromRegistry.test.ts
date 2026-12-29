import assert from "node:assert/strict";
import test from "node:test";
import { makeFontFaceCssFromRegistry } from "./makeFontFaceCssFromRegistry";

test("the showcase theme CSS declares Figtree from the font registry", async () => {
  assert.equal(
    await makeFontFaceCssFromRegistry(),
    `@font-face {
  font-display: swap;
  font-family: Figtree;
  font-style: normal;
  font-weight: 300 900;
  src: url("/fonts/figtree-latin.woff2") format("woff2");
}
`,
  );
});

test("the showcase theme CSS omits curated aliases loaded by verified JS FontFace", async () => {
  const css = await makeFontFaceCssFromRegistry();
  assert.doesNotMatch(css, /Avandar Grove|Avandar Screen|Avandar Circuit/);
});
