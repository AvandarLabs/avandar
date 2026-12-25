import { match } from "ts-pattern";
import { MotionSettings } from "./MotionSettings/MotionSettings";
import type { MotionRect } from "./getOverlayTimings";
import type {
  MotionOptions,
  MotionSettingsTheme,
} from "./MotionSettings/MotionSettings";
import type { CSSProperties } from "react";

/** Reveal and continuity treatments available to any TransitionSeries. */
export const SCENE_TRANSITION_KINDS = [
  "cut",
  "dissolve",
  "wipe",
  "aperture",
  "spatial",
  "handoff",
  "morph",
] as const;
/** Reveal and continuity treatments available to any TransitionSeries. */
export type SceneTransitionKind = (typeof SCENE_TRANSITION_KINDS)[number];
/** Native stage geometry and motion controls for a scene boundary. */
export type SceneTransitionProps = {
  kind: SceneTransitionKind;
  anchor?: MotionRect;
  origin?: {
    x: number;
    y: number;
  };
  width?: number;
  height?: number;
  cameraMotion?: boolean;
  motionBlur?: boolean;
  motion?: MotionOptions;
  /** Corner radius a morph starts from, in stage pixels. 12 when unthemed. */
  morphRadius?: number;
  /**
   * How far past the frame's diagonal an aperture opens. 1.05 when unthemed.
   */
  apertureOverscan?: number;
  /** Hides a wipe's seam behind an opaque band that crosses with it. */
  band?: WipeBand;
  /** Pauses an aperture part of the way open, around one subject. */
  dwell?: ApertureDwell;
  /** Blurs a spatial move only on this stretch of it, not on all of it. */
  blurSpan?: BlurSpan;
};
/** A stretch of a move, as the shares of it that are done at both ends. */
export type BlurSpan = Readonly<{ from: number; until: number }>;
/** An opaque band across a wipe's full height, `width` stage pixels wide. */
export type WipeBand = Readonly<{ width: number }>;
/**
 * The pause of an aperture: the radius it holds, in stage pixels, and the part
 * of the transition it holds it for, as fractions of its length.
 */
export type ApertureDwell = Readonly<{
  radius: number;
  from: number;
  until: number;
}>;
/**
 * Where a wipe's band is, in stage pixels from the left, for the component
 * that draws the band above both scenes. It starts and ends outside the stage,
 * and the seam it hides runs down its middle.
 */
export function getWipeBandBounds({
  progress,
  band,
  width,
}: Readonly<{ progress: number; band: WipeBand; width: number }>): {
  left: number;
  right: number;
} {
  const left = progress * (width + band.width) - band.width;
  return { left, right: left + band.width };
}
/**
 * The radius at which an aperture has fully opened, in stage pixels, for the
 * curve that turns a pause's radius into a part of the opening.
 */
export function getApertureOpenRadius({
  width = 1600,
  height = 840,
  apertureOverscan = 1.05,
}: Readonly<
  Pick<SceneTransitionProps, "width" | "height" | "apertureOverscan">
>): number {
  return Math.hypot(width, height) * apertureOverscan;
}
/** The seam under a band's middle, kept on the stage. */
function _getBandSeam({
  progress,
  band,
  width,
}: Readonly<{ progress: number; band: WipeBand; width: number }>): number {
  const { left, right } = getWipeBandBounds({ progress, band, width });
  return Math.max(0, Math.min(width, (left + right) / 2));
}
/** The clip of a wipe's incoming scene, up to its edge or its band's middle. */
function _getWipeClipPath({
  progress,
  band,
  width,
}: Readonly<{ progress: number; band?: WipeBand; width: number }>): string {
  return band
    ? `inset(0 ${width - _getBandSeam({ progress, band, width })}px 0 0)`
    : `inset(0 ${(1 - progress) * 100}% 0 0)`;
}
/**
 * The clip of the outgoing scene. A theme's ground may be translucent, so the
 * part a band has passed is cut away and not only painted over.
 */
function _getExitClipPath({
  props: { band, width = 1600 },
  kind,
  progress,
}: Readonly<{
  props: SceneTransitionProps;
  kind: SceneTransitionKind;
  progress: number;
}>): string | undefined {
  return kind === "wipe" && band
    ? `inset(0 0 0 ${_getBandSeam({ progress, band, width })}px)`
    : undefined;
}
function _getTransitionClipPath({
  props,
  entering,
  kind,
  progress,
}: Readonly<{
  props: SceneTransitionProps;
  entering: boolean;
  kind: SceneTransitionKind;
  progress: number;
}>): string | undefined {
  const {
    width = 1600,
    height = 840,
    morphRadius = 12,
    apertureOverscan = 1.05,
  } = props;
  const origin = props.origin ?? { x: width / 2, y: height / 2 };
  const anchor = props.anchor ?? {
    x: width * 0.36,
    y: height * 0.47619,
    width: width * 0.15,
    height: height / 14,
  };
  if (!entering) {
    return _getExitClipPath({ props, kind, progress });
  }
  return match(kind)
    .with("aperture", () => {
      return `circle(${progress * Math.hypot(width, height) * apertureOverscan}px at ${origin.x}px ${origin.y}px)`;
    })
    .with("morph", () => {
      return `inset(${(1 - progress) * anchor.y}px ${(1 - progress) * (width - anchor.x - anchor.width)}px ${(1 - progress) * (height - anchor.y - anchor.height)}px ${(1 - progress) * anchor.x}px round ${morphRadius * (1 - progress)}px)`;
    })
    .with("wipe", () => {
      return _getWipeClipPath({ progress, band: props.band, width });
    })
    .with("handoff", () => {
      return _getWipeClipPath({ progress, width });
    })
    .with("cut", "dissolve", "spatial", () => {
      return undefined;
    })
    .exhaustive();
}
/** A spatial move's blur, strongest in the middle of its span or of itself. */
function _getSpatialBlur({
  progress,
  span,
  settings: { transitionBlur, blurStrength, shutterAngle },
}: Readonly<{
  progress: number;
  span?: BlurSpan;
  settings: ReturnType<typeof MotionSettings.resolveMotionSettings>;
}>): string | undefined {
  const { from, until } = span ?? { from: 0, until: 1 };
  if (span && (progress <= from || progress >= until)) {
    return undefined;
  }
  const share = Math.sin(((progress - from) / (until - from)) * Math.PI);
  return `blur(${(share * transitionBlur * blurStrength * shutterAngle) / 180}px)`;
}
/**
 * Scene geometry is independent of playback history and uses one native UI
 * instance per scene.
 */
export function getSceneTransitionStyle({
  progress,
  entering,
  props,
  theme = MotionSettings.getClassicMotionSettingsTheme(),
}: Readonly<{
  progress: number;
  entering: boolean;
  props: SceneTransitionProps;
  theme?: MotionSettingsTheme;
}>): CSSProperties {
  const {
    width = 1600,
    height = 840,
    cameraMotion = true,
    motionBlur = true,
  } = props;
  const kind = cameraMotion ? props.kind : "dissolve";
  const settings = MotionSettings.resolveMotionSettings({
    options: props.motion,
    theme,
  });
  const clipPath = _getTransitionClipPath({ props, entering, kind, progress });
  return {
    clipPath,
    opacity: kind === "dissolve" && entering ? progress : 1,
    transform:
      kind === "spatial"
        ? `translateX(${(entering ? 1 - progress : -progress) * width}px)`
        : undefined,
    filter:
      kind === "spatial" && motionBlur
        ? _getSpatialBlur({ progress, span: props.blurSpan, settings })
        : undefined,
  };
}
