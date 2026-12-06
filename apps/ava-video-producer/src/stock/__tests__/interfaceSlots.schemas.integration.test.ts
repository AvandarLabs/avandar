import assert from "node:assert/strict";
import test from "node:test";
import { dotMatrixInputSchema } from "../presets/DotMatrix/DotMatrix.schema";
import { statusCycleInputSchema } from "../presets/StatusCycle/StatusCycle.schema";
import { stockContracts } from "../registry/stockContracts";

[0, 101].forEach((total) => {
  test(`Dot Matrix preserves cohort sum boundary ${total}`, () => {
    const input = {
      ...stockContracts["dot-matrix"].defaultInput,
      groups: [
        { label: "a", value: total ? 100 : 0, selected: true },
        { label: "b", value: total ? 1 : 0, selected: false },
      ],
    };
    [dotMatrixInputSchema].forEach((schema) => {
      const result = schema.safeParse(input);
      assert.equal(result.success, false);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["groups"],
            message: "The cohort must contain 1 to 100 authored examples.",
          },
        ]);
      }
    });
  });
});

test("Status Cycle preserves exact minimum state spacing", () => {
  [11, 12].forEach((spacing) => {
    const input = {
      ...stockContracts["status-cycle"].defaultInput,
      states: [
        { label: "a", detail: "a", at: 12 },
        { label: "b", detail: "b", at: 12 + spacing },
      ],
    };
    [statusCycleInputSchema].forEach((schema) => {
      const result = schema.safeParse(input);
      assert.equal(result.success, spacing === 12);
      if (!result.success) {
        assert.deepEqual(result.error.issues, [
          {
            code: "custom",
            path: ["states"],
            message:
              "States must arrive in authored order at least twelve frames apart.",
          },
        ]);
      }
    });
  });
});

test("structural interfaces retain authored character limits", () => {
  const cases = [
    [
      "dot-matrix",
      { ...stockContracts["dot-matrix"].defaultInput, heading: "x".repeat(53) },
    ],
    [
      "stagger-cards",
      {
        ...stockContracts["stagger-cards"].defaultInput,
        cards: [
          { label: "x".repeat(15), detail: "ok", color: "$color.accent" },
        ],
      },
    ],
    [
      "word-reveal",
      { words: [{ word: "x".repeat(7), accented: false }], showArrow: false },
    ],
    [
      "status-cycle",
      {
        ...stockContracts["status-cycle"].defaultInput,
        states: [
          { label: "x".repeat(15), detail: "ok", at: 12 },
          { label: "ok", detail: "ok", at: 24 },
        ],
      },
    ],
  ] as const;
  cases.forEach(([preset, input]) => {
    assert.equal(
      stockContracts[preset].inputSchema.safeParse(input).success,
      false,
    );
  });
});
