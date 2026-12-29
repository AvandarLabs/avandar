import { ClassBreakLabel } from "./ClassBreakLabel";
import { SCHEME_CARDS, ZONE_GRID } from "./classBreakPlaces.constants";
import type { Input } from "./ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

const CONTEXT = { x: ZONE_GRID.left, width: 864, y: 28, bottom: 42 };
const SIDE = { y: 72, bottom: 113, maxLines: 3 };
const BEFORE = { ...SIDE, x: ZONE_GRID.left, width: 440 };
const AFTER = { ...SIDE, x: SCHEME_CARDS.left, width: SCHEME_CARDS.width };

/** What the example is about, and the names of the zones and the schemes. */
export function ClassBreakHeadings({
  copy,
}: Readonly<Pick<Input, "copy">>): ReactNode {
  return (
    <>
      <ClassBreakLabel
        {...CONTEXT}
        maxLines={1}
        text={copy.context}
        kind="heading"
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <ClassBreakLabel
        {...BEFORE}
        text={copy.before}
        kind="heading"
        fit={{ slotId: "copy.before", fieldPath: ["copy", "before"] }}
      />
      <ClassBreakLabel
        {...AFTER}
        text={copy.after}
        kind="heading"
        fit={{ slotId: "copy.after", fieldPath: ["copy", "after"] }}
      />
    </>
  );
}
