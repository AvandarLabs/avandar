import {
  PERMISSION_NOTCH_RIGHT_PROTRUSION,
  PERMISSION_NOTCH_VERTICAL_PROTRUSION,
  PERMISSION_UNIT_HALF_STROKE,
  type PermissionFramePose,
  type PermissionGrantPose,
  type PermissionThemeMetrics,
} from "../EffectivePermissionGrantsTextGeometry";
import { PermissionRoles } from "../PermissionRoles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../EffectivePermissionGrants.schema";

type PermissionObstacleOptions = {
  input: Input;
  timeline: readonly PermissionFramePose[];
  metrics: Readonly<PermissionThemeMetrics>;
  isSlotVisible: (pose: Readonly<PermissionFramePose>) => boolean;
};

function _getStaticDiagramBoxes(input: Readonly<Input>): StockObstacleBox[] {
  const rankLines: StockObstacleBox[] = PermissionRoles.values.map((role) => {
    const rankY = 440 - PermissionRoles.rank[role] * 90;
    return {
      xMin: 210,
      xMax: 820,
      yMin: rankY - PERMISSION_UNIT_HALF_STROKE,
      yMax: rankY + PERMISSION_UNIT_HALF_STROKE,
    };
  });
  const ladderLine: StockObstacleBox = {
    xMin: 790 - PERMISSION_UNIT_HALF_STROKE,
    xMax: 790 + PERMISSION_UNIT_HALF_STROKE,
    yMin: 170,
    yMax: 440,
  };
  const requiredY = 440 - PermissionRoles.rank[input.requiredRole] * 90;
  const requiredNotch: StockObstacleBox = {
    xMin: 725 - PERMISSION_UNIT_HALF_STROKE,
    xMax: 741 + PERMISSION_NOTCH_RIGHT_PROTRUSION,
    yMin: requiredY - 10 - PERMISSION_NOTCH_VERTICAL_PROTRUSION,
    yMax: requiredY + 10 + PERMISSION_NOTCH_VERTICAL_PROTRUSION,
  };
  const grantRails: StockObstacleBox[] = input.grants.map((_grant, index) => {
    const railX = 255 + index * 90;
    return {
      xMin: railX - PERMISSION_UNIT_HALF_STROKE,
      xMax: railX + PERMISSION_UNIT_HALF_STROKE,
      yMin: 170,
      yMax: 440,
    };
  });
  return [...rankLines, ladderLine, requiredNotch, ...grantRails];
}

function _getGrantPoseBoxes(
  grant: Readonly<PermissionGrantPose>,
  gateVisible: boolean,
  emphasisHalf: number,
): StockObstacleBox[] {
  const tokenCenterX = grant.x + grant.closure * 23;
  const tokenBoxes: StockObstacleBox[] = grant.tokenVisible
    ? [
        {
          xMin: tokenCenterX - 11,
          xMax: tokenCenterX + 11,
          yMin: grant.y - 11,
          yMax: grant.y + 11,
        },
      ]
    : [];
  const gateBoxes: StockObstacleBox[] =
    grant.isExcluded && gateVisible
      ? [
          {
            xMin: grant.x - 20 - emphasisHalf,
            xMax: grant.x - 20 + emphasisHalf,
            yMin: grant.y - 21,
            yMax: grant.y + 21,
          },
          ...(grant.closure > 0
            ? [
                {
                  xMin: grant.x - 20,
                  xMax: grant.x - 20 + 40 * grant.closure,
                  yMin: grant.y - emphasisHalf,
                  yMax: grant.y + emphasisHalf,
                },
              ]
            : []),
        ]
      : [];
  return [...tokenBoxes, ...gateBoxes];
}

function _getDynamicPoseBoxes(
  pose: Readonly<PermissionFramePose>,
  requiredY: number,
  emphasisHalf: number,
): StockObstacleBox[] {
  const resultMarker: StockObstacleBox = {
    xMin: 790 - 14 - emphasisHalf,
    xMax: 790 + 14 + emphasisHalf,
    yMin: pose.resultY - 14 - emphasisHalf,
    yMax: pose.resultY + 14 + emphasisHalf,
  };
  const resultLink: StockObstacleBox[] = pose.resultLinkVisible
    ? [
        {
          xMin: 754,
          xMax: 776,
          yMin: Math.min(requiredY, pose.resultY) - PERMISSION_UNIT_HALF_STROKE,
          yMax: Math.max(requiredY, pose.resultY) + PERMISSION_UNIT_HALF_STROKE,
        },
      ]
    : [];
  const grantShapes = pose.grants.flatMap((grant) => {
    return _getGrantPoseBoxes(grant, pose.gateVisible, emphasisHalf);
  });
  return [resultMarker, ...resultLink, ...grantShapes];
}

/**
 * Collects every static and animated obstacle box that coexists with a slot
 * across `timeline` for `effective-permission-grants`.
 */
export function getPermissionObstacleBoxes(
  options: Readonly<PermissionObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, metrics, isSlotVisible } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  const requiredY = 440 - PermissionRoles.rank[input.requiredRole] * 90;
  const staticBoxes = _getStaticDiagramBoxes(input);
  const dynamicBoxes = visiblePoses.flatMap((pose) => {
    return _getDynamicPoseBoxes(pose, requiredY, metrics.emphasisHalf);
  });
  return [...staticBoxes, ...dynamicBoxes];
}
