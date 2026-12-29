import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDashboardWidgetLineLabels } from "./getDashboardWidgetLineLabels";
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
/** Widget kind selects a stable typographic treatment without merging lines. */
export function DashboardWidgetContent(props: Readonly<Props>): ReactNode {
  const { widget, x, index, container, hasRoughBox, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labels = getDashboardWidgetLineLabels(props);
  const color =
    widget.kind === "note" ? tokens.color.textMuted : tokens.color.text;
  return (
    <g>
      {labels.map((label, lineIndex) => {
        return (
          <g
            key={lineIndex}
            data-widget-line={widget.id}
            data-line-index={lineIndex}
          >
            {widget.kind === "list" ? (
              <circle cx={x + 14} cy={label.y - 4} r={2} fill={accent} />
            ) : undefined}
            <FitText
              {...label}
              fit={{
                slotId: `widgets.${index}.lines.${lineIndex}`,
                fieldPath: ["widgets", index, "lines", lineIndex],
                container,
                unsupportedGeometry: hasRoughBox ? "rough-box" : undefined,
              }}
              color={color}
            />
          </g>
        );
      })}
    </g>
  );
}
