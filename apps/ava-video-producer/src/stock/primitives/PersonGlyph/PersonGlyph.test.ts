/** Person presentations expose roles and posture without demographic data. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PersonGlyph } from "./PersonGlyph";

test("postures use distinct local SVG geometry with role-only badges", () => {
  const outputs = (["standing", "seated", "walking"] as const).map(
    (posture) => {
      return renderToStaticMarkup(
        createElement(
          "svg",
          null,
          createElement(PersonGlyph, {
            x: 30,
            y: 40,
            size: 48,
            posture,
            role: "participant",
            color: "#9fefca",
          }),
        ),
      );
    },
  );
  assert.equal(new Set(outputs).size, 3);
  outputs.forEach((markup) => {
    assert.match(markup, /<circle/);
    assert.match(markup, /<path/);
    assert.doesNotMatch(markup, /image|href|NaN|Infinity/);
  });
  const worker = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(PersonGlyph, { x: 30, y: 40, role: "worker" }),
    ),
  );
  assert.notEqual(worker, outputs[0]);
});

const FIGURES = [
  {
    posture: "standing",
    both: "M0 -4 V12 M-10 5 L0 0 L10 5 M0 12 L-7 25 M0 12 L7 25",
    left: "M0 -4 V12 M0 0 L10 5 M0 12 L-7 25 M0 12 L7 25",
    right: "M0 -4 V12 M-10 5 L0 0 M0 12 L-7 25 M0 12 L7 25",
    none: "M0 -4 V12 M0 12 L-7 25 M0 12 L7 25",
  },
  {
    posture: "seated",
    both: "M0 -4 V9 H12 V24 M0 9 L-8 14 V24 M-10 3 L0 0 L11 4",
    left: "M0 -4 V9 H12 V24 M0 9 L-8 14 V24 M0 0 L11 4",
    right: "M0 -4 V9 H12 V24 M0 9 L-8 14 V24 M-10 3 L0 0",
    none: "M0 -4 V9 H12 V24 M0 9 L-8 14 V24",
  },
  {
    posture: "walking",
    both: "M0 -4 L-3 11 M-11 7 L0 0 L10 -2 M-3 11 L-12 23 M-3 11 L10 18",
    left: "M0 -4 L-3 11 M0 0 L10 -2 M-3 11 L-12 23 M-3 11 L10 18",
    right: "M0 -4 L-3 11 M-11 7 L0 0 M-3 11 L-12 23 M-3 11 L10 18",
    none: "M0 -4 L-3 11 M-3 11 L-12 23 M-3 11 L10 18",
  },
] as const;

FIGURES.forEach(({ posture, both, left, right, none }) => {
  test(`a ${posture} person loses only the arms that are left out`, () => {
    const paths = ([undefined, "left", "right", "both"] as const).map(
      (omittedArms) => {
        const markup = renderToStaticMarkup(
          createElement(PersonGlyph, { x: 0, y: 0, posture, omittedArms }),
        );
        return markup.match(/<path d="([^"]*)"/)?.[1];
      },
    );
    assert.deepEqual(paths, [both, left, right, none]);
  });
});

test("invalid glyph dimensions fail before emitting geometry", () => {
  [0, Infinity, NaN, -10, 161].forEach((size) => {
    return assert.throws(() => {
      return renderToStaticMarkup(
        createElement(PersonGlyph, { x: 0, y: 0, size }),
      );
    });
  });
});
