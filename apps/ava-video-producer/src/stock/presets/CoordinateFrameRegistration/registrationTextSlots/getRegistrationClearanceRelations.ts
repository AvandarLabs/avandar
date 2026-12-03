import type { Input } from "../CoordinateFrameRegistration.schema";

/** Neighboring slot ids that bound a registration text slot's clearance. */
export type RegistrationClearance = Readonly<{
  slotId: string;
  above?: readonly string[];
  below?: readonly string[];
  left?: readonly string[];
  right?: readonly string[];
}>;

function _gridRelations(
  input: Input,
  frame: "source" | "target",
): readonly RegistrationClearance[] {
  return [
    {
      slotId: `frames.${frame}`,
      left: frame === "target" ? ["frames.source"] : [],
      right: frame === "source" ? ["frames.target"] : [],
      above: ["copy.before", "copy.after"],
      below: [`frames.${frame}Unit`],
    },
    {
      slotId: `frames.${frame}Unit`,
      left: [`axes.${frame}.symbol`],
      right: frame === "source" ? ["frames.targetUnit"] : [],
      above: [`frames.${frame}`],
    },
    {
      slotId: `axes.${frame}.symbol`,
      right: [`frames.${frame}Unit`],
      below: [`axes.${frame}.minimum`],
    },
    {
      slotId: `axes.${frame}.minimum`,
      above: [`axes.${frame}.symbol`],
      below: [`axes.${frame}.maximum`],
    },
    {
      slotId: `axes.${frame}.maximum`,
      above: [`axes.${frame}.minimum`],
      below: input.landmarks.flatMap((_, index) => {
        return [`landmarks.${index}.number`, `landmarks.${index}.label`];
      }),
    },
  ];
}

function _pairRelations(
  input: Input,
  index: number,
): readonly RegistrationClearance[] {
  const prefix = `landmarks.${index}`;
  return (["sourcePair", "targetPair"] as const).map((field) => {
    return {
      slotId: `${prefix}.${field}`,
      left: index ? [`landmarks.${index - 1}.${field}`] : [],
      right:
        index < input.landmarks.length - 1
          ? [`landmarks.${index + 1}.${field}`]
          : [],
      above: [`${prefix}.${field === "sourcePair" ? "id" : "sourcePair"}`],
      below: field === "sourcePair" ? [`${prefix}.targetPair`] : [],
    };
  });
}

function _ledgerRelations(
  input: Input,
  index: number,
): readonly RegistrationClearance[] {
  const prefix = `landmarks.${index}`;
  return [
    {
      slotId: `${prefix}.number`,
      above: ["axes.source.maximum", "axes.target.maximum"],
      right: [`${prefix}.label`],
      below: [`${prefix}.id`],
    },
    {
      slotId: `${prefix}.label`,
      above: ["axes.source.maximum", "axes.target.maximum"],
      left: [`${prefix}.number`],
      right:
        index < input.landmarks.length - 1
          ? [`landmarks.${index + 1}.number`]
          : [],
      below: [`${prefix}.id`],
    },
    {
      slotId: `${prefix}.id`,
      left: index ? [`landmarks.${index - 1}.id`] : [],
      right:
        index < input.landmarks.length - 1 ? [`landmarks.${index + 1}.id`] : [],
      above: [`${prefix}.number`, `${prefix}.label`],
      below: input.showCoordinatePairs ? [`${prefix}.sourcePair`] : [],
    },
    ...(input.showCoordinatePairs ? _pairRelations(input, index) : []),
  ];
}

/**
 * Builds directional neighbor clearance relations between every copy, grid,
 * axis, and landmark slot in the coordinate frame registration scene.
 *
 * Called by `getRegistrationSlotsWithClearance` to clamp adjacent text bounds.
 */
export function getRegistrationClearanceRelations(
  input: Input,
): readonly RegistrationClearance[] {
  return [
    { slotId: "copy.context", below: ["copy.before", "copy.after"] },
    ...["copy.before", "copy.after"].map((slotId) => {
      return {
        slotId,
        above: ["copy.context"],
        below: ["frames.source", "frames.target"],
        left: slotId === "copy.after" ? ["copy.before"] : [],
        right: slotId === "copy.before" ? ["copy.after"] : [],
      };
    }),
    ...(["source", "target"] as const).flatMap((frame) => {
      return _gridRelations(input, frame);
    }),
    ...input.landmarks.flatMap((_, index) => {
      return _ledgerRelations(input, index);
    }),
  ];
}
