import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getSocketPointFromIndex } from "./getSocketPointFromIndex";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ExpiringLease.schema";

/** Stock preset identity for Expiring Lease slots. */
export const EXPIRING_LEASE_ITEM = "expiring-lease";

const DOCK_CENTER_X = 480;
const DOCK_CENTER_Y = 430;
const DOCK_RADIUS = 34;
const SOCKET_RADIUS = 32;
const COLLAR_RADIUS = 46;
const COLLAR_STROKE = 5;
const TOKEN_RADIUS = 12;

/** Scaled stroke halves for Expiring Lease rings, routes, and collars. */
export type LeaseThemeMetrics = {
  emphasisHalf: number;
  defaultHalf: number;
  collarHalf: number;
};

/** Circular obstacle with stroke-expanded outer radius in viewBox coords. */
export type LeaseCircleObstacle = {
  centerX: number;
  centerY: number;
  radius: number;
};

/** Swept capsule obstacle along the holder-to-dock route and token path. */
export type LeaseRouteCorridor = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  radius: number;
};

/** Combined circular and route-corridor obstacles for one lease layout. */
export type LeaseSceneObstacles = {
  circles: LeaseCircleObstacle[];
  route: LeaseRouteCorridor;
};

type LeaseSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type LeaseDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled ring, route, and collar half-strokes from the theme. */
export function getLeaseThemeMetrics(
  theme: ResolvedVideoTheme,
): LeaseThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    collarHalf: scales.stroke(COLLAR_STROKE) / 2,
  };
}

/** Creates a non-text neighbor identity for Expiring Lease diagnostics. */
export function createLeaseNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: EXPIRING_LEASE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or travel-easing diagnostics for one lease slot. */
export function getLeaseSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<LeaseDiagnosticOptions>): LeaseSlotDiagnostic | undefined {
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Builds the native `text.graphic.value` role without unused style props. */
export function getLeaseNativeValueRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const valueRole = theme.semantic.text.graphic.value;
  return {
    ...valueRole,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _createSocketCircle(
  index: number,
  numParticipants: number,
  emphasisHalf: number,
): LeaseCircleObstacle {
  const point = getSocketPointFromIndex({ index, numParticipants });
  return {
    centerX: point.x,
    centerY: point.y,
    radius: SOCKET_RADIUS + emphasisHalf,
  };
}

/** Returns all socket rings, optional collar, dock, and route corridor. */
export function getLeaseSceneObstacles(
  input: Readonly<Input>,
  metrics: LeaseThemeMetrics,
): LeaseSceneObstacles {
  const numParticipants = input.participants.length;
  const holderIndex = input.participants.findIndex(
    propEq("id", input.holderId),
  );
  const holderPoint = getSocketPointFromIndex({
    index: holderIndex,
    numParticipants,
  });
  const sockets = input.participants.map((_participant, index) => {
    return _createSocketCircle(index, numParticipants, metrics.emphasisHalf);
  });
  const collar = input.showLifetime
    ? [
        {
          centerX: holderPoint.x,
          centerY: holderPoint.y,
          radius: COLLAR_RADIUS + metrics.collarHalf,
        },
      ]
    : [];
  const dock: LeaseCircleObstacle = {
    centerX: DOCK_CENTER_X,
    centerY: DOCK_CENTER_Y,
    radius: DOCK_RADIUS + metrics.emphasisHalf,
  };
  return {
    circles: [...sockets, ...collar, dock],
    route: {
      startX: holderPoint.x,
      startY: holderPoint.y,
      endX: DOCK_CENTER_X,
      endY: DOCK_CENTER_Y,
      radius: Math.max(metrics.defaultHalf, TOKEN_RADIUS),
    },
  };
}
