import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMNS, ROW_Y } from "../ledgerLayout.constants";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import { SetupFadeIn } from "../SetupFadeIn";
import { MeasureGroup } from "./MeasureGroup";
import type { ReactNode } from "react";

/** The fields before anything is in them. */
export function EmptyFields({
  frame,
  accent,
  height,
}: Readonly<{ frame: number; accent: string; height: number }>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  return (
    <SetupFadeIn frame={frame}>
      <MeasureGroup {...{ height, stroke, strokeWidth }} />
      {ProseSemanticRoles.values.map((role) => {
        return (
          <SteadyRect
            key={role}
            data-empty-field={role}
            {...{ ...COLUMNS[role], height, stroke, strokeWidth }}
            y={ROW_Y}
            rx={scales.corner(corner.chip)}
            fill="none"
          />
        );
      })}
    </SetupFadeIn>
  );
}
