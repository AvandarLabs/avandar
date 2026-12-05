import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  widget: Input["widgets"][number];
  x: number;
  y: number;
  width: number;
  bodyLines: number;
  index: number;
  container: TextFitContainer;
  hasRoughBox: boolean;
  accent: string;
};
const TEXT: { breakLongWords: boolean; normalizeWhitespace: boolean } = {
  breakLongWords: true,
  normalizeWhitespace: true,
};
/** Widget kind selects a stable typographic treatment without merging lines. */
export function DashboardWidgetContent({
  widget,
  x,
  y,
  width,
  bodyLines,
  index,
  container,
  hasRoughBox,
  accent,
}: Readonly<Props>): ReactNode {
  const label = useLineStyle({ widget, width, x, bodyLines });
  return (
    <g>
      {widget.lines.map((text, lineIndex) => {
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
            <FitText
              {...TEXT}
              {...label}
              fit={{
                slotId: `widgets.${index}.lines.${lineIndex}`,
                fieldPath: ["widgets", index, "lines", lineIndex],
                container,
                unsupportedGeometry: hasRoughBox ? "rough-box" : undefined,
              }}
              text={text}
              y={lineY}
            />
          </g>
        );
      })}
    </g>
  );
}

function useLineStyle({
  widget,
  width,
  x,
  bodyLines,
}: Readonly<Pick<Props, "widget" | "width" | "x" | "bodyLines">>) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return {
    x: x + (widget.kind === "list" ? 22 : 12),
    width: width - (widget.kind === "list" ? 34 : 24),
    fontSize: widget.kind === "value" ? (16 as const) : (12 as const),
    maxLines: widget.kind === "value" ? 4 : bodyLines,
    color: widget.kind === "note" ? tokens.color.textMuted : tokens.color.text,
  };
}
