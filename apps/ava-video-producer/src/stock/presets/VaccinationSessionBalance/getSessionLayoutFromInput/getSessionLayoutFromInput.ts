import { prop, propEq } from "@avandar/utils";
import { SESSION_GEOMETRY } from "../sessionGeometry.constants";
import type { Input } from "../VaccinationSessionBalance.schema";

type Unit = Input["units"][number];

/**
 * One unit's journey: up from its port, across its own overhead lane, then
 * down to its resting place. The frames mark where each leg starts and ends.
 */
export type SessionUnitRoute = Unit & {
  portX: number;
  laneY: number;
  terminalX: number;
  terminalY: number;
  liftAt: number;
  liftedAt: number;
  travelAt: number;
  arrivedAt: number;
  descendAt: number;
  landAt: number;
};

/**
 * One recipient's pocket for `numUnits` units and the slot that names them.
 * `width` is the space the pocket reserves in the row and `centerX` is the
 * middle of the units resting in it.
 */
export type SessionRecipientSlot = Input["recipients"][number] & {
  pocket: { x: number; width: number; numUnits: number; centerX: number };
  /** `x` is the center of the label and `y` its first baseline. */
  labelSlot: { x: number; y: number; width: number };
  /** Frame by which the theme's reveal must have shown them completely. */
  readyAt: number;
};

/** Where everything in a session goes, and when. */
export type SessionLayout = {
  units: SessionUnitRoute[];
  recipients: SessionRecipientSlot[];
  lastLandAt: number;
  /** First frame on which a total may be painted. */
  totalsAt: number;
};

const NUM_COHORTS = 3;
const FIRST_PORT_X = 54;
const PORT_PITCH = 14;
const FIRST_LANE_Y = 180;
const LANE_PITCH = 12;
const TRAY_PITCH = 9;
/** Every recipient is readable before the first unit starts its descent. */
const RECIPIENTS_READY_AT = 89;
const FIRST_TOTALS_FRAME = 109;

/**
 * Labels hang below the pockets in two staggered rows. Neighbors in one row
 * sit two pitches apart, which leaves a gap for the leader to the row below.
 */
const LABEL = {
  width: 92,
  pitch: 50,
  minX: 332,
  maxX: 596,
  rowBaselines: [360, 425],
} as const;

function _getPockets({
  units,
  recipients,
}: Readonly<Input>): Array<SessionRecipientSlot["pocket"]> {
  const { firstX, baseWidth, widthPerUnit, unitInset } =
    SESSION_GEOMETRY.pocket;
  const sizes = recipients.map(({ id }) => {
    const numUnits = units.filter(propEq("recipientId", id)).length;
    return { numUnits, width: baseWidth + widthPerUnit * numUnits };
  });
  return sizes.map(({ numUnits, width }, index) => {
    const x = sizes.slice(0, index).reduce<number>((left, size) => {
      return left + size.width;
    }, firstX);
    const centerX = x + unitInset + (widthPerUnit * (numUnits - 1)) / 2;
    return { x, width, numUnits, centerX };
  });
}

/**
 * Label centers as close to their pocket centers as the spacing allows, in
 * the same order, so leaders between the two never cross.
 */
function _getLabelCenters(
  pockets: ReadonlyArray<SessionRecipientSlot["pocket"]>,
): number[] {
  return pockets
    .reduce<number[]>((centers, { centerX }, index) => {
      const minX = index === 0 ? LABEL.minX : centers[index - 1] + LABEL.pitch;
      return [...centers, Math.max(centerX, minX)];
    }, [])
    .map((center, index) => {
      return Math.min(
        center,
        LABEL.maxX - LABEL.pitch * (pockets.length - 1 - index),
      );
    });
}

function _getTerminal({
  unit,
  input,
  pockets,
}: Readonly<{
  unit: Unit;
  input: Input;
  pockets: ReadonlyArray<SessionRecipientSlot["pocket"]>;
}>): Pick<SessionUnitRoute, "terminalX" | "terminalY"> {
  const position = input.units
    .filter((peer) => {
      return (
        peer.outcome === unit.outcome && peer.recipientId === unit.recipientId
      );
    })
    .findIndex(propEq("id", unit.id));
  if (unit.outcome === "administered") {
    const { unitInset, widthPerUnit } = SESSION_GEOMETRY.pocket;
    const pocketIndex = input.recipients.findIndex(({ id }) => {
      return id === unit.recipientId;
    });
    return {
      terminalX: pockets[pocketIndex].x + unitInset + widthPerUnit * position,
      terminalY: SESSION_GEOMETRY.usedPanel.terminalY,
    };
  }
  const tray =
    unit.outcome === "remaining"
      ? SESSION_GEOMETRY.remainingTray
      : SESSION_GEOMETRY.lossTray;
  return {
    terminalX: tray.firstX + TRAY_PITCH * position,
    terminalY: tray.terminalY,
  };
}

function _getSchedule(
  index: number,
): Omit<
  SessionUnitRoute,
  keyof Unit | "portX" | "laneY" | "terminalX" | "terminalY"
> {
  const cohort = index % NUM_COHORTS;
  // Each leg starts only after every unit has finished the one before. That
  // keeps units apart by port spacing while they rise, by lane spacing while
  // they cross and by resting place while they descend, whatever mix of
  // outcomes the input holds.
  return {
    liftAt: 44 + 2 * cohort,
    liftedAt: 60 + 2 * cohort,
    travelAt: 65 + cohort,
    arrivedAt: 87 + cohort,
    descendAt: 90 + cohort,
    landAt: 104 + 2 * cohort,
  };
}

/**
 * Plans a dose session: every unit's route and timing, every recipient's
 * pocket and label slot, and when totals may appear.
 *
 * `VaccinationSessionBalance` computes it once per input and shares it with
 * `DoseToken`, `SessionFurniture`, `SessionRecipients` and `SessionTotals`,
 * so a unit always lands in an opening that is drawn for it.
 */
export function getSessionLayoutFromInput(
  input: Readonly<Input>,
): SessionLayout {
  const pockets = _getPockets(input);
  const labelCenters = _getLabelCenters(pockets);
  const units = input.units.map((unit, index) => {
    return {
      ...unit,
      portX: FIRST_PORT_X + PORT_PITCH * index,
      laneY: FIRST_LANE_Y - LANE_PITCH * index,
      ..._getTerminal({ unit, input, pockets }),
      ..._getSchedule(index),
    };
  });
  const lastLandAt = Math.max(...units.map(prop("landAt")));
  return {
    units,
    recipients: input.recipients.map((recipient, index) => {
      return {
        ...recipient,
        pocket: pockets[index],
        labelSlot: {
          x: labelCenters[index],
          y: LABEL.rowBaselines[index % LABEL.rowBaselines.length],
          width: LABEL.width,
        },
        readyAt: RECIPIENTS_READY_AT,
      };
    }),
    lastLandAt,
    totalsAt: Math.max(FIRST_TOTALS_FRAME, lastLandAt + 1),
  };
}
