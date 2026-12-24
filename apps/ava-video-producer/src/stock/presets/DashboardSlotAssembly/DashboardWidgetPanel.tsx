import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DashboardWidgetContent } from "./DashboardWidgetContent";
import { getDashboardWidgetTextBox } from "./getDashboardWidgetTextBox";
import {
  FEATURE_CONTACT,
  getWidgetRectFromInput,
} from "./getWidgetRectFromInput";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type WidgetPanelStyle = {
  rx: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
};
type WidgetPanelGeometry = {
  panel: Omit<
    ReturnType<typeof getWidgetRectFromInput>,
    "minimumHeight" | "progress"
  > &
    WidgetPanelStyle;
  title: WidgetTitle;
  content: WidgetContent;
  container: TextFitContainer;
  hasRoughBox: boolean;
};
type WidgetTitle = {
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: 14;
  maxLines: number;
  breakLongWords: boolean;
  normalizeWhitespace: boolean;
};
type WidgetContent = {
  widget: Input["widgets"][number];
  x: number;
  y: number;
  width: number;
  bodyLines: number;
  accent: string;
};

type Props = {
  widget: Input["widgets"][number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
};

type GetWidgetPanelGeometryOptions = {
  widget: Input["widgets"][number];
  input: Input;
  frame: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

function _getPanelBox(panel: WidgetPanelGeometry["panel"]): TextFitContainer {
  return {
    left: panel.x,
    top: panel.y,
    width: panel.width,
    height: panel.height,
    radius: panel.rx,
    stroke: panel.strokeWidth / 2,
  };
}

type GetSizedPanelOptions = {
  panel: WidgetPanelGeometry["panel"];
  minimumHeight: number;
  progress: number;
  title: WidgetTitle;
  content: WidgetContent;
  data: GetWidgetPanelGeometryOptions["tokens"]["text"]["graphic"]["data"];
};

function _getSizedPanel({
  panel,
  minimumHeight,
  progress,
  title,
  content,
  data,
}: Readonly<GetSizedPanelOptions>): Pick<
  WidgetPanelGeometry,
  "panel" | "container" | "title" | "content"
> {
  const container = getDashboardWidgetTextBox({
    full: _getPanelBox(panel),
    minimumHeight,
    title,
    content,
    data,
  });
  return {
    panel: {
      ...panel,
      height: Motion.mix({
        t: progress,
        from: container.height,
        to: panel.height,
      }),
    },
    container,
    title,
    content,
  };
}

/** Samples the authored widget panel geometry. */
function _getWidgetPanelGeometry({
  widget,
  input,
  frame,
  accent,
  tokens,
  scales,
  motion,
}: Readonly<GetWidgetPanelGeometryOptions>): WidgetPanelGeometry {
  const { minimumHeight, progress, ...rect } = getWidgetRectFromInput({
    input,
    widgetId: widget.id,
    frame,
    motion,
  });
  const featured = widget.id === input.featuredWidgetId;
  const compact = input.layout === "feature-left" ? !featured : featured;
  const panel = {
    ...rect,
    ..._getPanelStyle({
      tokens,
      scales,
      highlight: featured && frame >= FEATURE_CONTACT,
      accent,
    }),
  };
  const title = _createWidgetTitleFromGeometry({ widget, rect, compact });
  const content = _createWidgetContentFromGeometry({
    widget,
    rect,
    compact,
    accent,
  });
  return {
    ..._getSizedPanel({
      panel,
      minimumHeight,
      progress,
      title,
      content,
      data: tokens.text.graphic.data,
    }),
    hasRoughBox: Boolean(tokens.sketch.box.roughness),
  };
}

function _getPanelStyle({
  tokens,
  scales,
  highlight,
  accent,
}: Readonly<
  Pick<GetWidgetPanelGeometryOptions, "tokens" | "scales" | "accent"> & {
    highlight: boolean;
  }
>): WidgetPanelStyle {
  return {
    rx: scales.corner(tokens.corner.cell),
    fill: tokens.color.surface,
    stroke: highlight ? accent : tokens.color.line,
    strokeWidth: Math.min(4, scales.stroke(tokens.stroke.outline)),
  };
}

function _PanelOutline({
  panel,
  rough,
}: Readonly<{
  panel: WidgetPanelGeometry["panel"];
  rough: boolean;
}>): ReactNode {
  const inset = panel.strokeWidth / 2 + (rough ? 1.5 : 0);
  return (
    <SteadyRect
      x={panel.x + inset}
      y={panel.y + inset}
      width={panel.width - 2 * inset}
      height={panel.height - 2 * inset}
      rx={Math.max(0, panel.rx - inset)}
      fill="none"
      stroke={panel.stroke}
      strokeWidth={panel.strokeWidth}
    />
  );
}

/** Builds the title layout while keeping the authored fixed font size. */
function _createWidgetTitleFromGeometry({
  widget,
  rect,
  compact,
}: Readonly<{
  widget: Input["widgets"][number];
  rect: Omit<WidgetPanelGeometry["panel"], keyof WidgetPanelStyle>;
  compact: boolean;
}>): WidgetTitle {
  return {
    text: widget.title,
    x: rect.x + 12,
    y: rect.y + 22,
    width: rect.width - 24,
    fontSize: 14 as const,
    maxLines: compact ? 2 : 3,
    breakLongWords: true,
    normalizeWhitespace: true,
  };
}

/** Builds the widget body layout with the authored compact-line limit. */
function _createWidgetContentFromGeometry({
  widget,
  rect,
  compact,
  accent,
}: Readonly<{
  widget: Input["widgets"][number];
  rect: Omit<WidgetPanelGeometry["panel"], keyof WidgetPanelStyle>;
  compact: boolean;
  accent: string;
}>): WidgetContent {
  return {
    widget,
    x: rect.x,
    y: rect.y + (compact ? 56 : 84),
    width: rect.width,
    bodyLines: compact ? 2 : 3,
    accent,
  };
}

/**
 * Panel geometry resizes while every title and body font size remains fixed.
 */
export function DashboardWidgetPanel(options: Readonly<Props>): ReactNode {
  const { widget, index, input, frame, accent } = options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { panel, title, content, container, hasRoughBox } =
    _getWidgetPanelGeometry({
      widget,
      input,
      frame,
      accent,
      tokens,
      scales,
      motion,
    });
  const { stroke: _stroke, strokeWidth: _strokeWidth, ...fillRect } = panel;
  return (
    <g data-widget-panel={widget.id} opacity={Number(frame >= 12)}>
      <StockRect
        data-widget={widget.id}
        data-widget-kind={widget.kind}
        {...fillRect}
        stroke="none"
      />
      <_PanelOutline panel={panel} rough={hasRoughBox} />
      <FitText
        {...title}
        fit={{
          slotId: `widgets.${index}.title`,
          fieldPath: ["widgets", index, "title"],
          container,
          unsupportedGeometry: hasRoughBox ? "rough-box" : undefined,
        }}
      />
      <DashboardWidgetContent
        {...content}
        index={index}
        container={container}
        hasRoughBox={hasRoughBox}
      />
    </g>
  );
}
