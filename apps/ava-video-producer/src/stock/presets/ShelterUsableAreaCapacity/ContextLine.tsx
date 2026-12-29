import { CONTEXT_COLUMN } from "./shelterPlaces.constants";
import { useWordStack } from "./WordStack/useWordStack";
import { WordStack } from "./WordStack/WordStack";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = { text: string; fontSize: FitTextSize };

/** The line over everything. It says that the example is made up. */
export function ContextLine({ text, fontSize }: Readonly<Props>): ReactNode {
  const { x, width, top, bottom } = CONTEXT_COLUMN;
  const { labels } = useWordStack({
    texts: [text],
    ...{ width, fontSize },
    room: { top, bottom, align: "top" },
  });
  return (
    <WordStack
      places={labels}
      {...{ x, width, fontSize }}
      fits={[{ slotId: "copy.context", fieldPath: ["copy", "context"] }]}
    />
  );
}
