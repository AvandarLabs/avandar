import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DashboardCheckedLabel } from "./DashboardCheckedLabel";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  widget: Input["widgets"][number];
  widgetIndex: number;
  x: number;
  y: number;
  width: number;
  bodyLines: number;
  accent: string;
};
/** Widget kind selects a stable typographic treatment without merging lines. */
export function DashboardWidgetContent({
  widget,
  widgetIndex,
  x,
  y,
  width,
  bodyLines,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labelX = x + (widget.kind === "list" ? 22 : 12);
  const classicWidth = width - (widget.kind === "list" ? 34 : 24);
  const color =
    widget.kind === "note" ? tokens.color.textMuted : tokens.color.text;
  return (
    <g>
      {widget.lines.map((_text, lineIndex) => {
        const lineY = y + lineIndex * bodyLines * 15.6;
        return (
          <g
            key={lineIndex}
            data-widget-line={widget.id}
            data-line-index={lineIndex}
          >
            {widget.kind === "list" ? (
              <circle cx={x + 14} cy={lineY - 4} r={2} fill={accent} />
            ) : undefined}
            <DashboardCheckedLabel
              slotId={`widgets.${widgetIndex}.lines.${lineIndex}`}
              x={labelX}
              y={lineY}
              classicWidth={classicWidth}
              color={color}
            />
          </g>
        );
      })}
    </g>
  );
}
