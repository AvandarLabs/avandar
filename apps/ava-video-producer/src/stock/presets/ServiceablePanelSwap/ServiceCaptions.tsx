import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SERVICE_PLACES } from "./getServiceLayoutFromInput";
import { SERVICE_CUES } from "./serviceCues.constants";
import type { Input } from "./ServiceablePanelSwap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const HEADING = { y: 58, bottom: 128, width: 276, maxLines: 4 };
const WORKER = { x: 48, y: 150, bottom: 197, width: 220, maxLines: 3 };
/** Under the place of the old part, up to the note at the very bottom. */
const REMOVED = {
  x: SERVICE_PLACES.removed,
  y: 566,
  bottom: 574,
  width: 900,
  maxLines: 1,
};
const EXAMPLE = { ...REMOVED, y: 590, bottom: 597 };

/** Every caption in its place, at the size its kind has room for. */
function useCaptions({
  labels,
  workerLabel,
}: Readonly<Pick<Input, "labels" | "workerLabel">>) {
  const rooms = {
    whole: { ...HEADING, x: 48, text: labels.whole },
    changed: { ...HEADING, x: 345, width: 270, text: labels.changed },
    retained: { ...HEADING, x: 640, text: labels.retained },
    worker: { ...WORKER, text: workerLabel },
    removed: { ...REMOVED, text: labels.removed },
    example: { ...EXAMPLE, text: labels.example },
  };
  const { whole, changed, retained, worker, removed, example } = rooms;
  const heading = useRoomyType({
    step: "xl",
    rooms: [whole, changed, retained],
  });
  const note = useRoomyType({ step: "xs", rooms: [removed, example] });
  return {
    whole: { ...whole, type: heading },
    changed: { ...changed, type: heading },
    retained: { ...retained, type: heading },
    worker: { ...worker, type: useRoomyType({ step: "md", rooms: [worker] }) },
    removed: { ...removed, type: note },
    example: { ...example, type: note },
  };
}

/** The words around the case, and those about the change once it is done. */
export function ServiceCaptions({
  input: { labels, workerLabel },
  frame,
}: Readonly<Props>): ReactNode {
  const { worker, ...captions } = useCaptions({ labels, workerLabel });
  const isDone = frame >= SERVICE_CUES.words;
  const names = [
    ...(["whole", "retained", "example"] as const),
    ...(isDone ? (["changed", "removed"] as const) : []),
  ];
  return (
    <>
      <RoomyLabel
        {...worker}
        fit={{ slotId: "workerLabel", fieldPath: ["workerLabel"] }}
      />
      {names.map((name) => {
        return (
          <RoomyLabel
            key={name}
            {...captions[name]}
            fit={{ slotId: `labels.${name}`, fieldPath: ["labels", name] }}
          />
        );
      })}
    </>
  );
}
