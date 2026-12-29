import { measureText } from "./textMeasureHelpers";
import { NUMBER_WIDTH, SIDES } from "./uncertaintyLayout.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../UncertaintyUnfold.schema";
import type { MeasuredText, PlacedText, TextBlock } from "./TextBlock.types";

type Bound = "lower" | "upper";

/** The value under one tick, before its height on the canvas is known. */
export type AnchorLabel = {
  field: Bound | "point";
  /**
   * What the value belongs to: the estimate itself, a bound, or a bound on an
   * end of the ruler, which is also that end's number.
   */
  kind: "estimate" | "bound" | "end";
  /** Where the tick stands. */
  tickX: number;
  x: number;
  anchor: PlacedText["anchor"];
  /** Row 1 stands under row 0, joined to its tick by a leader. */
  row: 0 | 1;
  value: MeasuredText;
  /** Names both roles where a bound equals the estimate. */
  roles: MeasuredText | undefined;
};

type Options = {
  input: Input;
  role: ResolvedTypeStyle;
  getX: (value: number) => number;
};

const FONT_SIZE = 12;
/** Holds the names of two roles on one line. */
const ROLES_WIDTH = 196;
/** Smallest gap between two values in one row. */
const VALUE_GAP = 8;
/** Space kept free on both sides of a leader. */
const LEADER_GAP = 6;

/**
 * The words that name a tick with two roles. No input carries them, because
 * the author only names the estimate and the interval as a whole.
 */
const ROLES = {
  lower: {
    id: "motionAtlas.uncertainty-unfold.roles.lower",
    message: "Estimate and lower bound",
  },
  upper: {
    id: "motionAtlas.uncertainty-unfold.roles.upper",
    message: "Estimate and upper bound",
  },
} as const satisfies Record<Bound, { id: string; message: string }>;

function _getWidth({ value, roles }: AnchorLabel): number {
  return Math.max(value.inkWidth, roles?.inkWidth ?? 0);
}

/** The bound that the estimate sits on, if any. */
function _getSharedBound(estimate: Input["estimate"]): Bound | undefined {
  return (["lower", "upper"] as const).find((bound) => {
    return estimate[bound] === estimate.point;
  });
}

function _getKind({
  field,
  input: { axis, estimate },
}: Readonly<{
  field: AnchorLabel["field"];
  input: Input;
}>): AnchorLabel["kind"] {
  if (field === "point") {
    return "estimate";
  }
  return [axis.min, axis.max].includes(estimate[field]) ? "end" : "bound";
}

function _makeLabel({
  field,
  options: { input, role, getX },
  width,
}: Readonly<{
  field: AnchorLabel["field"];
  options: Options;
  width: number;
}>): AnchorLabel {
  const { estimate } = input;
  const shared = field === "point" ? _getSharedBound(estimate) : undefined;
  const block = {
    fieldPath: ["estimate", field],
    fontSize: FONT_SIZE,
    maxLines: 3,
  } as const;
  const value: TextBlock = {
    ...block,
    text: String(estimate[field]),
    slotId: `estimate.${field}`,
    width,
  };
  const roles: TextBlock | undefined = shared && {
    ...block,
    text: ROLES[shared].message,
    slotId: "estimate.roles",
    width: ROLES_WIDTH,
  };
  const x = getX(estimate[field]);
  return {
    field,
    kind: _getKind({ field, input }),
    tickX: x,
    x,
    anchor: "middle",
    row: 0,
    value: measureText({ text: value, role }),
    roles: roles && measureText({ text: roles, role }),
  };
}

/**
 * Labels left to right, each at most as wide as asked. A bound that equals
 * the estimate has none.
 */
function _makeLabels({
  options,
  getWidth,
}: Readonly<{
  options: Options;
  getWidth: (field: AnchorLabel["field"]) => number;
}>): AnchorLabel[] {
  const { estimate } = options.input;
  return (["lower", "point", "upper"] as const)
    .filter((field) => {
      return field === "point" || estimate[field] !== estimate.point;
    })
    .map((field) => {
      return _makeLabel({ field, options, width: getWidth(field) });
    });
}

/** Moves a bound's value aside, only as far as the leader needs. */
function _makeRoomForLeader({
  label,
  leaderX,
}: Readonly<{ label: AnchorLabel; leaderX: number }>): AnchorLabel {
  const half = _getWidth(label) / 2;
  // Two values can differ and still share a tick, so their order decides.
  const isLeft = label.field === "lower";
  const edge = isLeft ? leaderX - LEADER_GAP : leaderX + LEADER_GAP;
  const isClear = isLeft ? label.x + half <= edge : label.x - half >= edge;
  return isClear
    ? label
    : { ...label, x: edge, anchor: isLeft ? "end" : "start" };
}

/**
 * Puts each value of the estimate under its own tick. Where two would touch,
 * the estimate's value drops to a second row at the end of a vertical leader
 * and the bounds keep to either side of it.
 */
export function getAnchorLabels(options: Readonly<Options>): AnchorLabel[] {
  const labels = _makeLabels({
    options,
    getWidth: () => {
      return NUMBER_WIDTH;
    },
  });
  const isCrowded = labels.slice(1).some((label, index) => {
    const previous = labels[index];
    const reach = (_getWidth(label) + _getWidth(previous)) / 2;
    return label.x - previous.x < reach + VALUE_GAP;
  });
  if (!isCrowded) {
    return labels;
  }
  const leaderX = options.getX(options.input.estimate.point);
  // Beside a leader at the ruler's end, the canvas leaves less room.
  const widths = {
    lower: leaderX - LEADER_GAP - SIDES.left,
    point: NUMBER_WIDTH,
    upper: SIDES.right - leaderX - LEADER_GAP,
  };
  return _makeLabels({
    options,
    getWidth: (field) => {
      return Math.min(NUMBER_WIDTH, widths[field]);
    },
  }).map((label) => {
    return label.field === "point"
      ? { ...label, row: 1 }
      : _makeRoomForLeader({ label, leaderX });
  });
}
