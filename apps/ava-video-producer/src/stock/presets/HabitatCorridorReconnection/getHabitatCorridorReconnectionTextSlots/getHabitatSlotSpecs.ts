import type { Input } from "../HabitatCorridorReconnection.schema";

/** Authored label placement metadata for one habitat text slot. */
export type HabitatSlotSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
}>;

type LandBalanceTotals = Readonly<{
  habitat: number;
  afterHabitat: number;
  other: number;
  afterOther: number;
}>;

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, number],
): HabitatSlotSpec {
  const [x, y, width, maxLines] = placement;
  return { fieldPath, text, x, y, width, maxLines };
}

function _getUpperCaptionSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  const stage = input.decision.stage;
  return [
    _createSpec(["copy", "map"], input.copy.map, [32, 30, 500, 2]),
    _createSpec(["copy", stage], input.copy[stage], [650, 30, 278, 3]),
    _createSpec(
      ["corridor", "label"],
      input.corridor.label,
      [300, 137, 360, 3],
    ),
    _createSpec(
      ["corridor", "dimensions"],
      `${input.corridor.lengthM} × ${input.corridor.widthM}`,
      [300, 190, 360, 2],
    ),
    _createSpec(
      ["copy", "lengthUnit"],
      input.copy.lengthUnit,
      [680, 190, 248, 1],
    ),
  ];
}

function _getLowerCaptionSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  return [
    _createSpec(["copy", "crossing"], input.copy.crossing, [270, 221, 420, 1]),
    _createSpec(["copy", "barrier"], input.copy.barrier, [350, 394, 260, 3]),
    _createSpec(
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      [32, 588, 896, 1],
    ),
    ...(input.showIllustrativeTraversal
      ? [
          _createSpec(
            ["copy", "traversal"],
            input.copy.traversal,
            [32, 441, 896, 1],
          ),
        ]
      : []),
  ];
}

function _getDecisionAndPatchSpecs(input: Readonly<Input>): HabitatSlotSpec[] {
  const patchSpecs = input.patches.flatMap((patch, index) => {
    return [
      _createSpec(["patches", index, "label"], patch.label, [
        32 + index * 684,
        200,
        212,
        3,
      ]),
      _createSpec(["patches", index, "areaHa"], String(patch.areaHa), [
        72 + index * 650,
        382,
        180,
        2,
      ]),
    ];
  });
  return [
    _createSpec(
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      [32, 90, 360, 3],
    ),
    _createSpec(
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      [550, 90, 378, 3],
    ),
    ...patchSpecs,
  ];
}

function _getLandBalanceTotals(input: Readonly<Input>): LandBalanceTotals {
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
      _createSpec(["copy", "areaUnit"], input.copy.areaUnit, [32, 467, 896, 1]),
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
      _createSpec(labelPath, label, [x, 512, 276, 3]),
      _createSpec(valuePath, value, [x, 555, 276, 2]),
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
