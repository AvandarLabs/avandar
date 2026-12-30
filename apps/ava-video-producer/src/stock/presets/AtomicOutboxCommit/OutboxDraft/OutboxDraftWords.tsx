import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OUTBOX_CUES } from "../outboxCues.constants";
import { OUTBOX_CARD } from "../outboxLayout.constants";
import { OutboxLiteral } from "../OutboxLiteral";
import { getWrittenText } from "./getWrittenText";
import { OutboxDraftCaption } from "./OutboxDraftCaption";
import { OutboxWriteLine } from "./OutboxWriteLine";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../AtomicOutboxCommit.schema";
import type { OutboxSide } from "../outboxLayout.constants";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  side: OutboxSide;
  box: TextFitContainer;
  /** The frame on which the writing starts. */
  cue: number;
  frame: number;
};

/** Frames the writing takes, as the theme's tempo scales them. */
const FRAMES = 34;
/** The places on a card, from its upper edge down. */
const PLACES = { value: 74, line: 84, identifier: 104 };

/** The word for a draft, its value as far as written, and its identifier. */
export function OutboxDraftWords({
  input: { change, labels, showIdentifier },
  side,
  box,
  cue,
  frame,
}: Readonly<Props>): ReactNode {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const writing = getCueProgress({
    frame,
    cue,
    frames: scale(FRAMES),
    last: OUTBOX_CUES.writeEnd,
    easing: travel.easing,
  });
  const { written, prefixes } = getWrittenText({ text: change.after, writing });
  const x = box.left + OUTBOX_CARD.inset;
  const literal = { x, container: box };
  return (
    <>
      <OutboxDraftCaption {...{ side, box }} text={labels.pending} />
      <OutboxLiteral
        {...literal}
        y={box.top + PLACES.value}
        value={written}
        slotId={`proposal.${side}.after`}
        fieldPath={["change", "after"]}
        envelopeTexts={prefixes}
      />
      <OutboxWriteLine x={x} y={box.top + PLACES.line} writing={writing} />
      {showIdentifier ? (
        <OutboxLiteral
          {...literal}
          y={box.top + PLACES.identifier}
          value={change.id}
          slotId={`proposal.${side}.id`}
          fieldPath={["change", "id"]}
        />
      ) : undefined}
    </>
  );
}
