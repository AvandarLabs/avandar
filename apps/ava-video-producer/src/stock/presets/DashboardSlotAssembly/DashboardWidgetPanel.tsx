import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DashboardCheckedLabel } from "./DashboardCheckedLabel";
import { DashboardWidgetContent } from "./DashboardWidgetContent";
import { getWidgetRectFromInput } from "./getWidgetRectFromInput";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type WidgetPanelStyle = {
  rx: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
};

type WidgetTitlePlacement = {
  x: number;
  y: number;
  classicWidth: number;
};

type WidgetContent = {
  widget: Input["widgets"][number];
  widgetIndex: number;
  x: number;
  y: number;
  width: number;
  bodyLines: number;
  accent: string;
};

type WidgetPanelGeometry = {
  panel: ReturnType<typeof getWidgetRectFromInput> & WidgetPanelStyle;
  title: WidgetTitlePlacement;
  content: WidgetContent;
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
  widgetIndex: number;
  input: Input;
  frame: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Samples the authored widget panel geometry. */
function _getWidgetPanelGeometry({
  widget,
  widgetIndex,
  input,
  frame,
  accent,
  tokens,
  scales,
  motion,
}: Readonly<GetWidgetPanelGeometryOptions>): WidgetPanelGeometry {
  const rect = getWidgetRectFromInput({
    input,
    widgetId: widget.id,
    frame,
    motion,
  });
  const featured = widget.id === input.featuredWidgetId;
  const compact = input.layout === "feature-left" ? !featured : featured;
  const panel = {
    ...rect,
    rx: scales.corner(tokens.corner.cell),
    fill: tokens.color.surface,
    stroke: featured ? accent : tokens.color.line,
    strokeWidth: scales.stroke(
      featured ? tokens.stroke.default : tokens.stroke.outline,
    ),
  };
  return {
    panel,
    title: {
      x: rect.x + 12,
      y: rect.y + 22,
      classicWidth: rect.width - 24,
    },
    content: {
      widget,
      widgetIndex,
      x: rect.x,
      y: rect.y + (compact ? 56 : 84),
      width: rect.width,
      bodyLines: compact ? 2 : 3,
      accent,
    },
  };
}

/**
 * Panel geometry resizes while every title and body font size remains fixed.
 */
export function DashboardWidgetPanel({
  widget,
  index,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { panel, title, content } = _getWidgetPanelGeometry({
    widget,
    widgetIndex: index,
    input,
    frame,
    accent,
    tokens,
    scales,
    motion,
  });
  return (
    <g
      data-widget-panel={widget.id}
      opacity={motion.reveal(frame, 12 + index * motion.stagger.list)}
    >
      <StockRect
        data-widget={widget.id}
        data-widget-kind={widget.kind}
        {...panel}
      />
      <DashboardCheckedLabel
        slotId={`widgets.${index}.title`}
        x={title.x}
        y={title.y}
        classicWidth={title.classicWidth}
      />
      <DashboardWidgetContent {...content} />
    </g>
  );
}
