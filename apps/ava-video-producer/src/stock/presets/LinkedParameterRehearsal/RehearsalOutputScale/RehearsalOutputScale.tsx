import { RehearsalBaselineMarker } from "../RehearsalBaselineMarker/RehearsalBaselineMarker";
import { RehearsalRuler } from "../RehearsalRuler";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../LinkedParameterRehearsal.schema";
import type { RehearsalOutputGetRehearsalPointerStateValue } from "../RehearsalOutput";
import type { ReactNode } from "react";

type Props = {
  output: Input["outputs"][number];
  index: number;
  envelopeTexts: readonly string[];
  showBaselineMarkers: boolean;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  computed: RehearsalOutputGetRehearsalPointerStateValue["computed"];
  pointerX: RehearsalOutputGetRehearsalPointerStateValue["pointerX"];
  baselineX: RehearsalOutputGetRehearsalPointerStateValue["baselineX"];
  y: RehearsalOutputGetRehearsalPointerStateValue["y"];
  color: RehearsalOutputGetRehearsalPointerStateValue["color"];
};
/** Places the ruler, baseline marker, and current output value. */
export function RehearsalOutputScale({
  output,
  index,
  envelopeTexts,
  showBaselineMarkers,
  tokens,
  computed,
  pointerX,
  baselineX,
  y,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <RehearsalRuler
        label={output.label}
        unit={output.unit}
        min={output.min}
        max={output.max}
        value={computed}
        y={y}
        lane={["outputs", index]}
        envelopeTexts={envelopeTexts}
      />
      <RehearsalBaselineMarker
        {...{ output, showBaselineMarkers, tokens, baselineX, y }}
        color={color}
      />
      <circle
        data-output-id={output.id}
        data-value={computed}
        cx={pointerX}
        cy={y}
        r={5}
        fill={color}
      />
    </>
  );
}
