import type { Input } from "../HabitatCorridorReconnection.schema";

/** Authored label placement and sketch-neighbor metadata for one slot. */
export type HabitatSlotSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
}>;

function _spec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, number],
  neighbors: readonly [boolean, boolean],
): HabitatSlotSpec {
  const [x, y, width, maxLines] = placement;
  const [hasBoxNeighbor, hasShapeNeighbor] = neighbors;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
  };
}

function _getUpperCaptionSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  const stage = input.decision.stage;
  return [
    _spec(["copy", "map"], input.copy.map, [32, 30, 500, 2], [false, false]),
    _spec(
      ["copy", stage],
      input.copy[stage],
      [650, 30, 278, 3],
      [false, false],
    ),
    _spec(
      ["corridor", "label"],
      input.corridor.label,
      [300, 137, 360, 3],
      [true, true],
    ),
    _spec(
      ["corridor", "dimensions"],
      `${input.corridor.lengthM} × ${input.corridor.widthM}`,
      [300, 190, 360, 2],
      [false, true],
    ),
    _spec(
      ["copy", "lengthUnit"],
      input.copy.lengthUnit,
      [680, 190, 248, 1],
      [false, true],
    ),
  ];
}

function _getLowerCaptionSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  return [
    _spec(
      ["copy", "crossing"],
      input.copy.crossing,
      [270, 221, 420, 1],
      [false, true],
    ),
    _spec(
      ["copy", "barrier"],
      input.copy.barrier,
      [350, 394, 260, 3],
      [false, true],
    ),
    _spec(
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      [32, 588, 896, 1],
      [false, false],
    ),
    ...(input.showIllustrativeTraversal
      ? [
          _spec(
            ["copy", "traversal"],
            input.copy.traversal,
            [32, 441, 896, 1],
            [false, true],
          ),
        ]
      : []),
  ];
}

function _getDecisionAndPatchSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  const patchSpecs = input.patches.flatMap((patch, index) => {
    return [
      _spec(
        ["patches", index, "label"],
        patch.label,
        [32 + index * 684, 200, 212, 3],
        [false, true],
      ),
      _spec(
        ["patches", index, "areaHa"],
        String(patch.areaHa),
        [72 + index * 650, 382, 180, 2],
        [false, true],
      ),
    ];
  });
  return [
    _spec(
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      [32, 90, 360, 3],
      [true, true],
    ),
    _spec(
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      [550, 90, 378, 3],
      [true, true],
    ),
    ...patchSpecs,
  ];
}

function _getLandBalanceTotals(input: Readonly<Input>): {
  habitat: number;
  afterHabitat: number;
  other: number;
  afterOther: number;
} {
  const habitat = input.patches.reduce((total, patch) => {
    return total + patch.areaHa;
  }, 0);
  const corridor = (input.corridor.lengthM * input.corridor.widthM) / 10000;
  const afterHabitat = habitat + corridor;
  return {
    habitat,
    afterHabitat,
    other: input.landBoundaryHa - habitat,
    afterOther: input.landBoundaryHa - afterHabitat,
  };
}

function _getLandBalanceSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  if (!input.showLandBalance) {
    return [
      _spec(
        ["copy", "areaUnit"],
        input.copy.areaUnit,
        [32, 467, 896, 1],
        [false, false],
      ),
    ];
  }
  const { habitat, afterHabitat, other, afterOther } =
    _getLandBalanceTotals(input);
  const columns: ReadonlyArray<
    [readonly string[], string, readonly string[], string]
  > = [
    [
      ["copy", "habitat"],
      input.copy.habitat,
      ["landBalance", "habitat"],
      `${habitat} → ${afterHabitat}`,
    ],
    [
      ["copy", "otherLand"],
      input.copy.otherLand,
      ["landBalance", "otherLand"],
      `${other} → ${afterOther}`,
    ],
    [
      ["copy", "areaUnit"],
      input.copy.areaUnit,
      ["landBoundaryHa"],
      String(input.landBoundaryHa),
    ],
  ];
  return columns.flatMap(([labelPath, label, valuePath, value], index) => {
    const x = 32 + index * 310;
    return [
      _spec(labelPath, label, [x, 512, 276, 3], [false, false]),
      _spec(valuePath, value, [x, 555, 276, 2], [false, false]),
    ];
  });
}

/** Lists every mounted label spec for `habitat-corridor-reconnection`. */
export function getHabitatSlotSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  return [
    ..._getUpperCaptionSpecs(input),
    ..._getLowerCaptionSpecs(input),
    ..._getDecisionAndPatchSpecs(input),
    ..._getLandBalanceSpecs(input),
  ];
}
