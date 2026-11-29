import assert from "node:assert/strict";
import test from "node:test";
import { ThemeLiteralCounter } from "../ThemeLiteralCounter";

test("unregistered font imports, hard-coded font features, and duplicate width formulas count as type", () => {
  const counts = ThemeLiteralCounter.countThemeLiteralsFromSource({
    fileName: "Sample.tsx",
    source: `
      import "@fontsource/inter";
      import faceUrl from "./Inter.woff2";
      function estimateTextWidth(text: string) { return text.length * 0.601; }
      const style = { fontFeatureSettings: '"tnum" 1', fontOpticalSizing: "none", fontSynthesis: "none" };
      const node = <g fontFamily="Inter" fontFeatureSettings='"kern" 0' />;
    `,
  });
  assert.equal(counts.type, 9);
});

test("stylesheet font feature literals count unless reading variables or CSS-wide keywords", () => {
  const counts = ThemeLiteralCounter.countThemeLiteralsFromSource({
    fileName: "Stage.module.css",
    source: `.a { font-feature-settings: "tnum" 1; font-optical-sizing: none; font-synthesis: none; }
      .b { font-feature-settings: inherit; }`,
  });
  assert.equal(counts.css, 3);
});
