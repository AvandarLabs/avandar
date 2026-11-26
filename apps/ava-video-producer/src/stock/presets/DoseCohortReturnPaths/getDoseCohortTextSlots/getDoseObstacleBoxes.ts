import { propEq } from "@avandar/utils";
import {
  DOSE_UNIT_HALF_STROKE,
  getDoseVisitMarkBox,
  type DoseFramePose,
  type DoseThemeMetrics,
} from "../DoseCohortReturnPathsTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../DoseCohortReturnPaths.schema";

/** Tagged 2D obstacle box for differential sketch and motion attribution. */
export type DoseObstacle = Readonly<
  StockObstacleBox & {
    kind: "shape" | "plain";
    motion?: "travel";
  }
>;

const PERSON_SCALE = 25 / 48;
const LEGEND_STATES = ["recorded", "missed", "not-due", "unknown"] as const;

function _getStaticTrackAndMarkBoxes(input: Readonly<Input>): DoseObstacle[] {
  const half = DOSE_UNIT_HALF_STROKE;
  const laneBoxes = input.participants.flatMap((participant, personIndex) => {
    const laneY = 185 + personIndex * 40;
    const trackBox: DoseObstacle = {
      xMin: 280,
      xMax: 900,
      yMin: laneY + 12 - half,
      yMax: laneY + 12 + half,
      kind: "shape",
    };
    const markBoxes: DoseObstacle[] = input.visits.map((visit, visitIndex) => {
      const state =
        participant.records.find(propEq("visitId", visit.id))?.state ??
        "unknown";
      return {
        ...getDoseVisitMarkBox(state, 380 + visitIndex * 155, laneY + 12),
        kind: "shape",
      };
    });
    return [trackBox, ...markBoxes];
  });
  const legendBoxes: DoseObstacle[] = LEGEND_STATES.map((state, index) => {
    return {
      ...getDoseVisitMarkBox(state, 30 + index * 230, 485),
      kind: "shape",
    };
  });
  return [...laneBoxes, ...legendBoxes];
}

function _getPoseDynamicBoxes(
  input: Readonly<Input>,
  pose: Readonly<DoseFramePose>,
  metrics: Readonly<DoseThemeMetrics>,
): DoseObstacle[] {
  const half = DOSE_UNIT_HALF_STROKE;
  return input.participants.flatMap((participant, personIndex) => {
    const laneY = 185 + personIndex * 40;
    const personX = pose.personXs[personIndex];
    const personY = laneY - 10;
    const personBox: DoseObstacle = {
      xMin: personX - 10 * PERSON_SCALE - metrics.personHalf,
      xMax: personX + 10 * PERSON_SCALE + metrics.personHalf,
      yMin: personY - 21 * PERSON_SCALE - metrics.personHalf,
      yMax: personY + 25 * PERSON_SCALE + metrics.personHalf,
      kind: "plain",
      motion: "travel",
    };
    const archBoxes: DoseObstacle[] = input.visits.flatMap(
      (visit, visitIndex) => {
        const state = participant.records.find(
          propEq("visitId", visit.id),
        )?.state;
        if (state !== "recorded") {
          return [];
        }
        const archX = 380 + visitIndex * 155 + pose.visitShifts[visitIndex];
        return [
          {
            xMin: archX - 14 - half,
            xMax: archX + 14 + half,
            yMin: laneY - 26 - half,
            yMax: laneY + 5,
            kind: "shape",
            motion: "travel",
          },
        ];
      },
    );
    return [personBox, ...archBoxes];
  });
}

/** Collects static tracks, marks, and per-pose arches and people. */
export function getDoseObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly DoseFramePose[],
  metrics: Readonly<DoseThemeMetrics>,
): DoseObstacle[] {
  const staticBoxes = _getStaticTrackAndMarkBoxes(input);
  const dynamicBoxes = timeline.flatMap((pose) => {
    return _getPoseDynamicBoxes(input, pose, metrics);
  });
  return [...staticBoxes, ...dynamicBoxes];
}

/** Shifts all static and dynamic obstacles into a moving visit column frame. */
export function getDoseVisitColumnObstacles(
  input: Readonly<Input>,
  timeline: readonly DoseFramePose[],
  metrics: Readonly<DoseThemeMetrics>,
  visitIndex: number,
): DoseObstacle[] {
  const staticBoxes = _getStaticTrackAndMarkBoxes(input);
  return timeline.flatMap((pose) => {
    const deltaX = pose.visitShifts[visitIndex];
    const dynamicBoxes = _getPoseDynamicBoxes(input, pose, metrics);
    return [...staticBoxes, ...dynamicBoxes].map((box) => {
      return {
        ...box,
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
      };
    });
  });
}
