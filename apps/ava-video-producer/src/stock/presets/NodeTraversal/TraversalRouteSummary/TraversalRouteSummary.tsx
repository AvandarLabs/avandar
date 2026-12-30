import { Pill } from "../../../graphics-common/Pill";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RouteSummaryCard } from "./RouteSummaryCard";
import { SUMMARY_TOP } from "./TraversalRouteSummary.constants";
import { useRouteSummaryBox } from "./useRouteSummaryBox";
import type { ReactNode } from "react";

type Props = {
  label: string;
  reserveLabel: string;
  accent: string;
};

/**
 * Keeps short route badges compact and long authored summaries in the header.
 * The Card values are read before the shape is chosen, so every render
 * reports them whichever shape it draws.
 */
export function TraversalRouteSummary({
  label,
  reserveLabel,
  accent,
}: Readonly<Props>): ReactNode {
  const card = GraphicThemeHooks.useGraphicProps({
    name: "Card",
    props: {},
  });
  const { left, right, pillWidth } = useRouteSummaryBox(reserveLabel);
  if (pillWidth === undefined) {
    return (
      <RouteSummaryCard
        label={label}
        reserveLabel={reserveLabel}
        accent={accent}
        right={right}
        card={card}
      />
    );
  }
  return (
    <Pill
      x={left}
      y={SUMMARY_TOP}
      width={pillWidth}
      text={label}
      fit={{ slotId: "header.route", fieldPath: ["route"] }}
      color={accent}
    />
  );
}
