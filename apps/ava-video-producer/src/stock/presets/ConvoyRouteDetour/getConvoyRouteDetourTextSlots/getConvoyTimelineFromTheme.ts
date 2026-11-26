import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { getClosedInteriorEncounterFromSegments } from "../getClosedInteriorEncounterFromSegments";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ConvoyFramePose } from "../ConvoyRouteDetourTextGeometry";

type Point = Readonly<{ x: number; y: number }>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getSafePrefix(input: Readonly<Input>): Point[] {
  const points = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const start = points[input.obstruction.segmentIndex];
  const end = points[input.obstruction.segmentIndex + 1];
  const encounters = points
    .slice(1, input.obstruction.segmentIndex + 1)
    .map((to, index) => {
      return {
        to,
        from: points[index],
        encounter: getClosedInteriorEncounterFromSegments({
          from: points[index],
          to,
          start,
          end,
        }),
      };
    });
  const crossingIndex = encounters.findIndex(({ encounter }) => {
    return encounter !== undefined;
  });
  const stopIndex =
    crossingIndex === -1 ? encounters.length - 1 : crossingIndex;
  const { from, to, encounter } = encounters[stopIndex];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const stop =
    length === 0
      ? 0
      : Math.max(0, (encounter ?? 1) - Math.min(0.08 / length, 0.35));
  return [
    ...points.slice(0, stopIndex + 1),
    {
      x: _mix(stop, from.x, to.x),
      y: _mix(stop, from.y, to.y),
    },
  ];
}

function _getPoint(points: readonly Point[], progress: number): Point {
  const isStationary = points.every((point) => {
    return point.x === points[0].x && point.y === points[0].y;
  });
  if (isStationary) {
    return { ...points[0] };
  }
  const clamped = Math.min(1, Math.max(0, progress));
  return getRoutePointFromProgress({ points, progress: clamped });
}

function _getHeading(points: readonly Point[], progress: number): number {
  const before = _getPoint(points, Math.max(0, progress - 0.001));
  const after = _getPoint(points, Math.min(1, progress + 0.001));
  return Math.atan2((after.y - before.y) * 280, (after.x - before.x) * 800);
}

function _sampleVehiclePose(
  theme: ResolvedVideoTheme,
  frame: number,
  prefix: readonly Point[],
  returning: readonly Point[],
  detour: readonly Point[],
): { vehicleX: number; vehicleY: number; heading: number } {
  const { motion } = theme.semantic;
  const approachProgress = _getProgress(theme, "travel", frame, 22, 28);
  const returnProgress = _getProgress(theme, "travel", frame, 60, motion.hero);
  const detourProgress = _getProgress(theme, "travel", frame, 78, 46);
  const point =
    frame < 60
      ? _getPoint(prefix, approachProgress)
      : frame < 78
        ? _getPoint(returning, returnProgress)
        : _getPoint(detour.slice(1), detourProgress);
  const incomingHeading = _getHeading(
    frame < 60 ? prefix : returning,
    frame < 60 ? approachProgress : returnProgress,
  );
  const detourHeading = _getHeading(detour.slice(1), detourProgress);
  const turn =
    ((detourHeading - incomingHeading + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const turnProgress = _getProgress(theme, "travel", frame, 72, motion.chip);
  return {
    vehicleX: 80 + point.x * 800,
    vehicleY: 180 + point.y * 280,
    heading:
      frame >= 78 ? detourHeading : incomingHeading + turn * turnProgress,
  };
}

/** Samples convoy vehicle, route width, and arrival gate state on 0..179. */
export function getConvoyTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ConvoyFramePose[] {
  const { motion } = theme.semantic;
  const motionScales = createVideoMotionScalesFromTokens(motion);
  const shapeScales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const blocked = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const detour = getConvoyRouteFromRole({ input, role: "detour" }).points;
  const prefix = _getSafePrefix(input);
  const returning =
    prefix.length === 2
      ? [prefix[prefix.length - 1], blocked[1]]
      : [...prefix.slice(1)].reverse();
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const vehicle = _sampleVehiclePose(theme, frame, prefix, returning, detour);
    const detourWidth = _mix(
      _getProgress(theme, "reveal", frame, 60, motion.hero),
      theme.semantic.stroke.emphasis,
      5,
    );
    return {
      frame,
      ...vehicle,
      gateReveal: _getProgress(theme, "reveal", frame, 114, revealDuration),
      routeVisible: input.routes.map((_route, index) => {
        return (
          _getProgress(
            theme,
            "reveal",
            frame,
            10 + index * motionScales.scaleStagger(3),
            motion.word,
          ) > 0
        );
      }),
      detourHalf: shapeScales.stroke(detourWidth) / 2,
    };
  });
}
