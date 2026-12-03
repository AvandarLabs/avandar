import { SketchedShape } from "../../../primitives/SketchedShape";
import { UncertaintyCheckedLabel } from "../UncertaintyCheckedLabel";
import { UncertaintyAxisMaximum } from "./UncertaintyAxisMaximum";
import { UncertaintyContextLabel } from "./UncertaintyContextLabel";
import { useUncertaintyAxisPresentation } from "./useUncertaintyAxisPresentation";
import type { Input } from "../UncertaintyUnfold.schema.ts";
import type { ReactNode } from "react";
/** Authored context and labels for the fixed uncertainty ruler. */
export type Props = { input: Input };
/** Renders static context and finite ruler endpoints. */
export function UncertaintyAxis(props: Readonly<Props>): ReactNode {
  const presentation = useUncertaintyAxisPresentation(props);

  return (
    <>
      <UncertaintyContextLabel {...presentation} />
      <UncertaintyCheckedLabel slotId="estimate.label" />
      <SketchedShape
        shape={{ kind: "path", d: "M100 300 H860 M100 288 V312 M860 288 V312" }}
        profile={presentation.tokens.sketch.shape}
        stroke={presentation.tokens.color.line}
        strokeWidth={presentation.scales.stroke(
          presentation.tokens.stroke.default,
        )}
      />
      <UncertaintyCheckedLabel
        slotId="axis.min"
        color={presentation.tokens.color.textMuted}
      />
      <UncertaintyAxisMaximum {...presentation} />
    </>
  );
}
