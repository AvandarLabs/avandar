import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { getEdgeX, TRAY } from "./capacityPlaceHelpers";
import type { CapacityState } from "./useCapacityState";
import type { Input } from "./WorkspaceCapacityExtension.schema";
import type { ReactNode } from "react";

type Props = { input: Input; allowance: CapacityState["allowance"] };

/** The narrowest tray whose limit still fits over it, up to its edge. */
const LEAST_WIDTH = 270;
/** The room of a limit that reaches past the edge of a narrow tray. */
const USUAL_WIDTH = 380;

/** The limit that holds, right over the edge of a tray of that size. */
export function LimitLabel({
  input: { allowances },
  allowance,
}: Readonly<Props>): ReactNode {
  const { label, limit } = allowances[allowance];
  const edge = getEdgeX(limit);
  const isWide = edge - TRAY.left >= LEAST_WIDTH;
  const room = {
    text: `${label}: ${limit}`,
    width: isWide ? edge - TRAY.left : USUAL_WIDTH,
    maxLines: 2,
    y: 192,
    bottom: TRAY.top - 5,
  };
  const type = useFittingType({ step: "xs", rooms: [room] });
  return (
    <PlacedLabel
      {...{ ...room, type }}
      x={isWide ? edge : TRAY.left}
      anchor={isWide ? "end" : "start"}
      fit={{
        slotId: `allowances.${allowance}.label`,
        fieldPath: ["allowances", allowance, "label"],
      }}
    />
  );
}
