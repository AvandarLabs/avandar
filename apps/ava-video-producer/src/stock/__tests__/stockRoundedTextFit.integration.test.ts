import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";

test("Metric Counter's panel radius constrains the title at its baseline", () => {
  const preset = "metric-counter";
  const request = {
    preset,
    input: stockContracts[preset].defaultInput,
  } as const;
  const patch = { components: { Panel: { defaultProps: { radius: 350 } } } };
  const classic = exerciseBatch01Paint(request, [patch], 150, "classic");
  assert.ok(classic.report.ok);
  assert.match(
    classic.draw(),
    /<rect x="126" y="135" width="708" height="356" rx="350"/u,
  );
  const curated = exerciseBatch01Paint(request, [patch], 150, "figtree-studio");
  assert.partialDeepStrictEqual(
    curated.report.issues.find((issue) => {
      return issue.slotId === "label";
    }),
    { field: "input.label", reason: "word-overflow" },
  );
  assert.throws(curated.draw, /\/label: word-overflow/u);
});

test("Code Focus's window radius constrains the footer at its baseline", () => {
  const preset = "code-focus";
  const request = {
    preset,
    input: stockContracts[preset].defaultInput,
  } as const;
  const patch = {
    components: { CodeWindow: { defaultProps: { radius: 230 } } },
  };
  const classic = exerciseBatch01Paint(request, [patch], 150, "classic");
  assert.ok(classic.report.ok);
  assert.match(
    classic.draw(),
    /<rect x="70" y="111" width="820" height="411" rx="230"/u,
  );
  const curated = exerciseBatch01Paint(request, [patch], 150, "figtree-studio");
  assert.partialDeepStrictEqual(
    curated.report.issues.find((issue) => {
      return issue.slotId === "footer";
    }),
    { field: "input.footer", reason: "word-overflow" },
  );
  assert.throws(curated.draw, /\/footer: word-overflow/u);
});

test("Decision Fork's curved outcome card refuses a wide line at the first baseline", () => {
  const preset = "decision-fork";
  const input = stockContracts[preset].defaultInput;
  const branches = input.branches.map((branch, index) => {
    return index === 0 ? { ...branch, outcome: "W".repeat(11) } : branch;
  });
  const request = { preset, input: { ...input, branches } } as const;
  const patch = {
    components: { DecisionFork: { defaultProps: { outcomeRadius: 104 } } },
  };
  const classic = exerciseBatch01Paint(request, [patch], 150, "classic");
  assert.ok(classic.report.ok);
  const classicOutcome = Object.values(classic.report.layouts).find((entry) => {
    return entry.slot.slotId === "branches.0.outcome";
  });
  assert.equal(classicOutcome?.slot.width, 184);
  assert.match(
    classic.draw(),
    /<rect x="82\.66666666666666" y="424" width="208" height="94" rx="104"/u,
  );
  const curated = exerciseBatch01Paint(request, [patch], 150, "figtree-studio");
  assert.partialDeepStrictEqual(
    curated.report.issues.find((issue) => {
      return issue.slotId === "branches.0.outcome";
    }),
    { field: "input.branches.0.outcome", reason: "word-overflow" },
  );
  assert.throws(curated.draw, /\/branches\.0\.outcome: word-overflow/u);
});

test("A painted Metric Counter badge must fit the pill's effective SVG ellipse", () => {
  const preset = "metric-counter";
  const request = {
    preset,
    input: stockContracts[preset].defaultInput,
  } as const;
  const patch = {
    other: {
      video: {
        semantic: {
          corner: { scale: 8 },
          text: { graphic: { pill: { size: 17 } } },
        },
      },
    },
  };
  const classic = exerciseBatch01Paint(request, [patch], 150, "classic");
  assert.ok(classic.report.ok);
  assert.match(
    classic.draw(),
    /<rect x="748" y="44" width="148" height="30" rx="120"/u,
  );
  // Opaque ink from the upper arm of F in the Studio face.
  const ink = { x: 752.3125, y: 52.5625 };
  assert.ok(((ink.x - 822) / 74) ** 2 + ((ink.y - 59) / 15) ** 2 > 1);
  const curated = exerciseBatch01Paint(request, [patch], 150, "figtree-studio");
  assert.partialDeepStrictEqual(
    curated.report.issues.find((issue) => {
      return issue.slotId === "text.graphic.pill:FICTIONAL DATA";
    }),
    { field: "input", reason: "word-overflow" },
  );
  assert.throws(
    curated.draw,
    /\/text\.graphic\.pill:FICTIONAL DATA: word-overflow/u,
  );
});
