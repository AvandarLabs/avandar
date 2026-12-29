import { propEq } from "@avandar/utils";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DashboardContext } from "./DashboardContext";
import { DashboardGuides } from "./DashboardGuides";
import { DashboardWidgetPanel } from "./DashboardWidgetPanel/DashboardWidgetPanel";
import { GUIDES_END } from "./getWidgetRectFromInput";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DashboardSlotAssembly.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = GraphicProps & { input: Input };
const BOARD = {
  x: 16,
  y: 120,
  width: 928,
  height: 468,
  fill: "none",
} satisfies Pick<
  ComponentProps<"rect">,
  "x" | "y" | "width" | "height" | "fill"
>;
/** Authored panels dock into a common scope with fixed readable type. */
export function DashboardSlotAssembly({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const panelProps = { input, frame, accent };
  return (
    <g>
      <SteadyRect
        {...BOARD}
        rx={scales.corner(tokens.corner.card)}
        stroke={tokens.color.line}
        strokeWidth={Math.min(8, scales.stroke(tokens.stroke.default))}
        opacity={Number(frame >= 12)}
      />
      {input.showGuides && frame >= 44 && frame < GUIDES_END ? (
        <DashboardGuides layout={input.layout} frame={frame} accent={accent} />
      ) : undefined}
      {[...input.widgets]
        .sort((first, second) => {
          return (
            Number(second.id === input.featuredWidgetId) -
            Number(first.id === input.featuredWidgetId)
          );
        })
        .map((widget) => {
          return (
            <DashboardWidgetPanel
              key={widget.id}
              widget={widget}
              index={input.widgets.findIndex(propEq("id", widget.id))}
              {...panelProps}
            />
          );
        })}
      <DashboardContext input={input} frame={frame} />
    </g>
  );
}
