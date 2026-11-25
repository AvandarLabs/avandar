import {
  VOLUME_UNIT_HALF_STROKE,
  type VolumeFramePose,
} from "../EqualCountUnequalVolumeTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../EqualCountUnequalVolume.schema";

type VolumeObstacleOptions = {
  input: Input;
  timeline: readonly VolumeFramePose[];
  isSlotVisible: (pose: Readonly<VolumeFramePose>) => boolean;
};

function _getStaticScaleBoxes(input: Readonly<Input>): StockObstacleBox[] {
  return input.groups.flatMap((group, groupIndex) => {
    const shelfY = 135 + groupIndex * 200;
    const verticalAxis: StockObstacleBox = {
      xMin: 440 - VOLUME_UNIT_HALF_STROKE,
      xMax: 440 + VOLUME_UNIT_HALF_STROKE,
      yMin: shelfY + 27,
      yMax: shelfY + 160 + VOLUME_UNIT_HALF_STROKE,
    };
    const horizontalAxis: StockObstacleBox = {
      xMin: 440 - VOLUME_UNIT_HALF_STROKE,
      xMax: 900,
      yMin: shelfY + 160 - VOLUME_UNIT_HALF_STROKE,
      yMax: shelfY + 160 + VOLUME_UNIT_HALF_STROKE,
    };
    const countGuide: StockObstacleBox[] = input.showCountGuides
      ? [
          {
            xMin: 420 - VOLUME_UNIT_HALF_STROKE,
            xMax: 420 + VOLUME_UNIT_HALF_STROKE,
            yMin: shelfY + 45,
            yMax: shelfY + 45 + group.items.length * 39,
          },
        ]
      : [];
    return [verticalAxis, horizontalAxis, ...countGuide];
  });
}

function _getItemBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<VolumeFramePose>,
): StockObstacleBox[] {
  return input.groups.flatMap((group, groupIndex) => {
    const shelfY = 135 + groupIndex * 200;
    const tabX = pose.groupTabX[groupIndex];
    return group.items.flatMap((item, itemIndex) => {
      const itemY = shelfY + 62 + itemIndex * 39;
      const tabBox: StockObstacleBox = {
        xMin: tabX - VOLUME_UNIT_HALF_STROKE,
        xMax: tabX + 365 + VOLUME_UNIT_HALF_STROKE,
        yMin: itemY - 15 - VOLUME_UNIT_HALF_STROKE,
        yMax: itemY + 19 + VOLUME_UNIT_HALF_STROKE,
      };
      const stripWidth =
        ((460 * item.bytes) / input.measure.scaleMaximumBytes) * pose.unfolding;
      const stripBox: StockObstacleBox[] =
        stripWidth > 0
          ? [
              {
                xMin: 440,
                xMax: 440 + stripWidth,
                yMin: itemY - 10,
                yMax: itemY + 8,
              },
            ]
          : [];
      const connectorBox: StockObstacleBox[] =
        pose.unfolding > 0
          ? [
              {
                xMin: tabX + 365,
                xMax: 440,
                yMin: itemY - VOLUME_UNIT_HALF_STROKE,
                yMax: itemY + VOLUME_UNIT_HALF_STROKE,
              },
            ]
          : [];
      return [tabBox, ...stripBox, ...connectorBox];
    });
  });
}

/**
 * Collects every scale axis, count guide, tab frame, connector, and byte strip
 * that coexists with a non-tab slot across `timeline`.
 */
export function getVolumeObstacleBoxes(
  options: Readonly<VolumeObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, isSlotVisible } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  const staticBoxes = _getStaticScaleBoxes(input);
  const dynamicBoxes = visiblePoses.flatMap((pose) => {
    return _getItemBoxesForPose(input, pose);
  });
  return [...staticBoxes, ...dynamicBoxes];
}
