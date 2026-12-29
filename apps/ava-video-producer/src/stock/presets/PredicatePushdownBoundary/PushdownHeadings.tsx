import { PushdownLabel } from "./PushdownLabel";
import { PUSHDOWN_SOURCE, PUSHDOWN_TRAY } from "./pushdownPlaces.constants";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

const { left } = PUSHDOWN_SOURCE;
const SIDES = {
  source: { x: left, width: 440 },
  query: { x: PUSHDOWN_TRAY.left, width: PUSHDOWN_TRAY.width },
};
const CONTEXT = { x: left, width: 864, y: 28, bottom: 38, maxLines: 1 };
const DOCUMENT = { y: 52, bottom: 88, maxLines: 3 };
const PLACE = { y: 112, bottom: 156, maxLines: 3 };

/** What the example is about, and the names of both sides of the border. */
export function PushdownHeadings({
  input: { copy, labels },
}: Readonly<{ input: Input }>): ReactNode {
  return (
    <>
      <PushdownLabel
        {...CONTEXT}
        text={copy.context}
        step="xl"
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <PushdownLabel
        {...{ ...DOCUMENT, ...SIDES.source }}
        text={copy.source}
        step="xs"
        fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
      />
      <PushdownLabel
        {...{ ...DOCUMENT, ...SIDES.query }}
        text={copy.result}
        step="xs"
        fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
      />
      <PushdownLabel
        {...{ ...PLACE, ...SIDES.source }}
        text={labels.source}
        step="xl"
        fit={{ slotId: "labels.source", fieldPath: ["labels", "source"] }}
      />
      <PushdownLabel
        {...{ ...PLACE, ...SIDES.query }}
        text={labels.destination}
        step="xl"
        fit={{
          slotId: "labels.destination",
          fieldPath: ["labels", "destination"],
        }}
      />
    </>
  );
}
