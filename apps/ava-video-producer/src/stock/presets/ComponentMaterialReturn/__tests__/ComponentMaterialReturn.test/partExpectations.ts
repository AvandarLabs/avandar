import assert from "node:assert/strict";
import type { Input } from "../../ComponentMaterialReturn.schema";

/** The size of a part on a board of few parts, and on one of many. */
const PART_SIZES = {
  roomy: { width: 56, height: 40 },
  compact: { width: 26, height: 26 },
};
/** The frames on which each part is gripped, by returned and outside parts. */
const GRIPS: Readonly<Record<string, readonly number[]>> = {
  "4+1": [31, 45, 59, 72, 85],
  "2+0": [31, 49],
  "4+0": [31, 49, 67, 85],
  "6+3": [31, 40, 49, 58, 67, 76, 85, 93, 101],
  "6+0": [31, 43, 55, 67, 79, 91],
};
/** A mass with more characters than this has no room on its part. */
const LONGEST_MASS_ON_PART = 7;

/** When each part of an input is gripped. */
export function getGrips({
  parts,
  replacementInputs,
}: Readonly<Input>): readonly number[] {
  const grips = GRIPS[`${parts.length}+${replacementInputs.length}`];
  assert.ok(grips);
  return grips;
}

/** The size every part of an input has. */
export function getPartSize({
  parts,
  replacementInputs,
}: Readonly<Input>): (typeof PART_SIZES)["roomy"] {
  return parts.length + replacementInputs.length > 5
    ? PART_SIZES.compact
    : PART_SIZES.roomy;
}

/** The numbered names of all parts, with masses that have no room on them. */
export function getPartNames(input: Readonly<Input>): string[] {
  const items = [...input.parts, ...input.replacementInputs];
  const masses = items.map(({ massKg }) => {
    return `${massKg} ${input.copy.unit}`;
  });
  const isMassBehindName =
    getPartSize(input) === PART_SIZES.compact ||
    masses.some((mass) => {
      return mass.length > LONGEST_MASS_ON_PART;
    });
  return items.map(({ label }, index) => {
    const words = isMassBehindName ? [label, masses[index]] : [label];
    return `${index + 1}. ${words.filter(Boolean).join(", ")}`;
  });
}
