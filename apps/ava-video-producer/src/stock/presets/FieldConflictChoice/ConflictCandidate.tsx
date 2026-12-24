import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictCandidateCopy } from "./ConflictCandidateCopy";
import { ConflictCandidateSurface } from "./ConflictCandidateSurface";
import {
  CARD,
  getConflictCandidateStateFromField,
  type ConflictLane,
} from "./getConflictCandidateStateFromField";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  sourceIndex: number;
  fieldIndex: number;
  lane: ConflictLane;
  accent: string;
  /** Names the clip that keeps the card out of the one passing in front. */
  clipId: string | undefined;
};

/** A card's corner before the corner style scales it. */
const CARD_CORNER = 5;

/**
 * One source's value for one field, on its card. It stays as it was supplied,
 * whether it is chosen, passed over or still open.
 */
export function ConflictCandidate({
  source,
  sourceIndex,
  fieldIndex,
  lane,
  accent,
  clipId,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { field, input, decided, moved } = lane;
  const state = getConflictCandidateStateFromField({
    ...lane,
    source,
    sourceIndex,
  });
  const { isChosen, x, top } = state;
  const radius = scales.corner(CARD_CORNER);
  const isKept = isChosen || input.showRetainedAlternatives;
  return state.isHidden ? undefined : (
    <g opacity={state.opacity} clipPath={clipId && `url(#${clipId})`}>
      <ConflictCandidateSurface
        sourceId={source.id}
        fieldId={field.id}
        state={state}
        isResult={isChosen && moved === 1}
        accent={accent}
        accentOpacity={isChosen ? decided : 0}
        radius={radius}
      />
      <ConflictCandidateCopy
        source={{ ...source, index: sourceIndex }}
        fieldIndex={fieldIndex}
        candidateIndex={field.candidates.findIndex(
          propEq("sourceId", source.id),
        )}
        container={{ left: x, top, ...CARD, radius, stroke: 0.5 }}
        value={state.value}
        labels={input.labels}
        role={isChosen ? "result" : "alternatives"}
        decided={field.chosenSourceId !== null && isKept ? decided : undefined}
      />
    </g>
  );
}
