import assert from "node:assert/strict";
import test from "node:test";
import { evaluateWrittenAffineRule } from "./evaluateWrittenAffineRule";

type Case = Parameters<typeof evaluateWrittenAffineRule>[0] & {
  expected: number;
};

const CASES: Case[] = [
  { multiplier: 3, source: 0.1, offset: 0, expected: 0.3 },
  { multiplier: 1.1, source: 3, offset: 0, expected: 3.3 },
  { multiplier: 1.1, source: 3, offset: -3.3, expected: 0 },
  { multiplier: -0.1, source: 3, offset: 0.1, expected: -0.2 },
  { multiplier: 0, source: 7, offset: 0.7, expected: 0.7 },
  { multiplier: 2, source: 1e308, offset: -1e308, expected: 1e308 },
  { multiplier: 1e300, source: 1e-300, offset: 1e-7, expected: 1.0000001 },
  {
    multiplier: 1,
    source: 1234567890123456,
    offset: 0,
    expected: 1234567890123456,
  },
];

test("a rule gives the nearest number to its written decimal result", () => {
  CASES.forEach(({ expected, ...rule }) => {
    assert.equal(
      evaluateWrittenAffineRule(rule),
      expected,
      `${rule.multiplier} × ${rule.source} + ${rule.offset}`,
    );
  });
});
