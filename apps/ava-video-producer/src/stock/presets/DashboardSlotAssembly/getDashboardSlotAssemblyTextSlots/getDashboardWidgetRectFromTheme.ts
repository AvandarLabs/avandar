import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../DashboardSlotAssembly.schema";
import type { DashboardRect } from "../DashboardSlotAssemblyTextGeometry";

type WidgetRectAtFrameOptions = {
  input: Readonly<Input>;
  widgetIndex: number;
  frame: number;
  theme: ResolvedVideoTheme;
};

const DOCK_FRAMES = 24;
const DOCK_STAGGER_FRAMES = 12;

const LOOSE_PANELS: readonly DashboardRect[] = [
  { x: 24, y: 108, width: 400, height: 232 },
  { x: 472, y: 124, width: 464, height: 232 },
  { x: 48, y: 348, width: 408, height: 240 },
  { x: 496, y: 368, width: 440, height: 220 },
];

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _mixRect(
  progress: number,
  fromRect: Readonly<DashboardRect>,
  toRect: Readonly<DashboardRect>,
): DashboardRect {
  return {
    x: _mix(progress, fromRect.x, toRect.x),
    y: _mix(progress, fromRect.y, toRect.y),
    width: _mix(progress, fromRect.width, toRect.width),
    height: _mix(progress, fromRect.height, toRect.height),
  };
}

function _getLooseRect(
  input: Readonly<Input>,
  widgetIndex: number,
): DashboardRect {
  const widget = input.widgets[widgetIndex];
  const panel = LOOSE_PANELS[widgetIndex];
  return widget.kind === "value"
    ? { ...panel, width: panel.width - 64, height: 168 }
    : { ...panel };
}

function _getDockedSlotRect(
  input: Readonly<Input>,
  widgetIndex: number,
  supportingPosition: number,
): DashboardRect {
  const featured = input.widgets[widgetIndex].id === input.featuredWidgetId;
  const numSupporting = input.widgets.length - 1;
  if (input.layout === "feature-left") {
    if (featured) {
      return { x: 24, y: 132, width: 396, height: 444 };
    }
    const height = (444 - 8 * (numSupporting - 1)) / numSupporting;
    return {
      x: 432,
      y: 132 + supportingPosition * (height + 8),
      width: 504,
      height,
    };
  }
  if (featured) {
    return { x: 24, y: 132, width: 912, height: 198 };
  }
  const width = (912 - 8 * (numSupporting - 1)) / numSupporting;
  return {
    x: 24 + supportingPosition * (width + 8),
    y: 342,
    width,
    height: 234,
  };
}

/**
 * Pure renderer-free widget panel rectangle matching `getWidgetRectFromInput`
 * across loose, staged, and docked frames without importing `src/motion.ts`.
 */
export function getDashboardWidgetRectFromTheme(
  options: Readonly<WidgetRectAtFrameOptions>,
): DashboardRect {
  const { input, widgetIndex, frame, theme } = options;
  const widget = input.widgets[widgetIndex];
  const featured = widget.id === input.featuredWidgetId;
  const supportingPosition = input.widgets
    .filter((candidate) => {
      return candidate.id !== input.featuredWidgetId;
    })
    .findIndex((candidate) => {
      return candidate.id === widget.id;
    });
  const slot = _getDockedSlotRect(input, widgetIndex, supportingPosition);
  const loose = _getLooseRect(input, widgetIndex);
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: featured
      ? 40
      : 64 + supportingPosition * scales.scaleStagger(DOCK_STAGGER_FRAMES),
    authoredFrames: DOCK_FRAMES,
  });
  const staging = featured
    ? 0
    : getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 40,
        authoredFrames: DOCK_FRAMES,
      });
  const staged = _mixRect(staging, loose, {
    x: slot.x + 8,
    y: slot.y + 4,
    width: slot.width,
    height: slot.height,
  });
  return _mixRect(progress, staged, slot);
}
