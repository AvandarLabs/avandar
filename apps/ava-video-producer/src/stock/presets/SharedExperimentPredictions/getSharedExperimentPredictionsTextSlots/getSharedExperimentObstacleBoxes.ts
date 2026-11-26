import {
  SHARED_EXPERIMENT_UNIT_HALF_STROKE,
  getSharedExperimentLaneY,
  type SharedExperimentFramePose,
} from "../SharedExperimentPredictionsTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedExperimentPredictions.schema";

const TRACK_PANEL_BOX: StockObstacleBox = {
  xMin: 390 - SHARED_EXPERIMENT_UNIT_HALF_STROKE,
  xMax: 930 + SHARED_EXPERIMENT_UNIT_HALF_STROKE,
  yMin: 130 - SHARED_EXPERIMENT_UNIT_HALF_STROKE,
  yMax: 520 + SHARED_EXPERIMENT_UNIT_HALF_STROKE,
};

/** Exact miter tip outset for the 90-degree 1 px chevron arrowheads. */
const CHEVRON_MITER_OUTSET = SHARED_EXPERIMENT_UNIT_HALF_STROKE / Math.SQRT1_2;

/** Exact butt-cap projection of the 45-degree 1 px chevron legs. */
const CHEVRON_LEG_OUTSET = SHARED_EXPERIMENT_UNIT_HALF_STROKE * Math.SQRT1_2;

function _getDifferenceArrowBox(laneY: number): StockObstacleBox {
  return {
    xMin: 192 - CHEVRON_MITER_OUTSET,
    xMax: 204 + CHEVRON_MITER_OUTSET,
    yMin: laneY + 23 - CHEVRON_LEG_OUTSET,
    yMax: laneY + 29 + CHEVRON_LEG_OUTSET,
  };
}

/**
 * Collects the track panel frame and visible difference arrows at `pose` for
 * all static outside-track labels.
 */
export function getSharedExperimentStaticObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<SharedExperimentFramePose>,
): StockObstacleBox[] {
  const differenceArrows =
    input.showDistanceDifferences && pose.observationVisible
      ? input.learners.map((_learner, index) => {
          return _getDifferenceArrowBox(getSharedExperimentLaneY(index));
        })
      : [];
  return [TRACK_PANEL_BOX, ...differenceArrows];
}
