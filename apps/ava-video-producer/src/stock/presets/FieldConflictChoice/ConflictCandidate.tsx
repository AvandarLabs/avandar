import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictCandidateCopy } from "./ConflictCandidateCopy";
import { ConflictCandidateSurface } from "./ConflictCandidateSurface/ConflictCandidateSurface";
import { getConflictCandidateStateFromField } from "./getConflictCandidateStateFromField";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  sourceIndex: number;
  fieldIndex: number;
  field: Input["fields"][number];
  input: Input;
  y: number;
  progress: number;
  accent: string;
};
/** A candidate panel's corner before the corner style scales it. */
const PANEL_CORNER = 5;

/** The type of `PANEL_CORNER` used by ConflictCandidate. */
export type ConflictCandidatePanelCornerValue = typeof PANEL_CORNER;

function _createPanelBounds({
  x,
  top,
  radius,
}: Readonly<{ x: number; top: number; radius: number }>) {
  return { left: x, top, width: 416, height: 66, radius, stroke: 0.5 };
}
/** A source value remains literal as its panel lifts into its chosen lane. */
export function ConflictCandidate(props: Readonly<Props>): ReactNode {
  const { source, sourceIndex, fieldIndex, field, input, progress, accent } =
    props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { value, isChosen, isResolved, isHidden, x, top, opacity } =
    getConflictCandidateStateFromField(props);
  if (isHidden) {
    return undefined;
  }
  return (
    <g opacity={opacity}>
      <ConflictCandidateSurface
        {...{ source, field, isChosen, progress, value, x, top }}
        scales={scales}
        panelCorner={PANEL_CORNER}
        tokens={tokens}
        accent={accent}
      />
      <ConflictCandidateCopy
        sourceLabel={source.label}
        sourceIndex={sourceIndex}
        fieldIndex={fieldIndex}
        candidateIndex={field.candidates.findIndex(
          propEq("sourceId", source.id),
        )}
        container={_createPanelBounds({
          x,
          top,
          radius: scales.corner(PANEL_CORNER),
        })}
        value={value}
        labels={input.labels}
        {...{ x, top, isChosen, isResolved, progress }}
      />
    </g>
  );
}
