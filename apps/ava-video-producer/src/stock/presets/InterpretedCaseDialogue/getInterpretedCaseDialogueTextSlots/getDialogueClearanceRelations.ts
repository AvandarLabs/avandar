import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { DialogueBubbleRect } from "../InterpretedCaseDialogueTextGeometry";

function _getBubbleInternalRelations(
  bubble: Readonly<DialogueBubbleRect>,
): StockTextNeighbors[] {
  const speaker = `${bubble.slotPrefix}.speaker`;
  const language = `${bubble.slotPrefix}.language`;
  const text = `${bubble.slotPrefix}.text`;
  return [
    { slotId: speaker, below: [language, text] },
    { slotId: language, above: [speaker], below: [text] },
    { slotId: text, above: [speaker, language] },
  ];
}

/**
 * Declares symmetric, transitive text-to-text clearance relations across
 * legend, people, and in-bubble slots of `interpreted-case-dialogue`.
 */
export function getDialogueClearanceRelations(
  bubbles: readonly DialogueBubbleRect[],
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.example",
      below: ["labels.original", "labels.interpreted"],
    },
    {
      slotId: "labels.original",
      above: ["labels.example"],
      right: ["labels.interpreted"],
    },
    {
      slotId: "labels.interpreted",
      above: ["labels.example"],
      left: ["labels.original"],
    },
    {
      slotId: "people.participant",
      right: ["people.interpreter", "people.worker"],
    },
    {
      slotId: "people.interpreter",
      left: ["people.participant"],
      right: ["people.worker"],
    },
    {
      slotId: "people.worker",
      left: ["people.participant", "people.interpreter"],
    },
    ...bubbles.flatMap(_getBubbleInternalRelations),
  ];
}
