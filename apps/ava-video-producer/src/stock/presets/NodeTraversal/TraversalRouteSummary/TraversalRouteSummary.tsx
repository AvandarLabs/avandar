import { Pill } from "../../../graphics-common/Pill";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTraversalRouteSummaryLayout } from "../getTraversalRouteSummaryLayout";
import { RouteSummaryCard } from "./RouteSummaryCard";
import type { NodeTraversalInput } from "../NodeTraversal.schema";
import type { ReactNode } from "react";

type Props = { input: NodeTraversalInput; accent: string };
/** Draws the same measured route shape and text declared by preflight. */
export function TraversalRouteSummary({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  // Keep the Card reader active whichever summary shape is selected.
  GraphicThemeHooks.useGraphicProps({ name: "Card", props: {} });
  const layout = getTraversalRouteSummaryLayout({
    input,
    theme: { ...theme, semantic },
    canvas: { width: 960, height: 600 },
  });
  return layout.kind === "card" ? (
    <RouteSummaryCard layout={layout} accent={accent} />
  ) : (
    <Pill
      x={layout.x}
      y={layout.y}
      width={layout.width}
      text={layout.text}
      slotContext={layout.slot}
      color={accent}
    />
  );
}
