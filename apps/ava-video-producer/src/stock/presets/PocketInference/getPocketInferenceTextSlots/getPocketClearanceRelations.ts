import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PocketInference.schema";

function _createVerticalChain(
  slotIds: readonly string[],
): StockTextNeighbors[] {
  return slotIds.map((slotId, index) => {
    const above = slotIds.slice(0, index);
    const below = slotIds.slice(index + 1);
    return {
      slotId,
      ...(above.length > 0 ? { above } : {}),
      ...(below.length > 0 ? { below } : {}),
    };
  });
}

/**
 * Returns symmetric transitive clearance relations among Pocket Inference
 * captions, cartridge labels, input labels, and response lines.
 */
export function getPocketClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const responseChain = [
    "response.label",
    ...input.response.lines.map((_line, index) => {
      return `response.lines.${index}`;
    }),
  ];
  return [
    ..._createVerticalChain(["copy.device", "copy.boundary", "copy.example"]),
    { slotId: "model.label", right: ["model.detail"] },
    { slotId: "model.detail", left: ["model.label"] },
    { slotId: "input.label", below: ["input.text"] },
    { slotId: "input.text", above: ["input.label"] },
    ..._createVerticalChain(responseChain),
  ];
}
