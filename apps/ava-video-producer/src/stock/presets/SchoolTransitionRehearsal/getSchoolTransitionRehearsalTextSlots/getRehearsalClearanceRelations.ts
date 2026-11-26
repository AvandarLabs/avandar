import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SchoolTransitionRehearsal.schema";

const STATIC_RELATIONS: readonly StockTextNeighbors[] = [
  {
    slotId: "labels.example",
    below: ["labels.setting", "labels.practice"],
  },
  {
    slotId: "labels.setting",
    above: ["labels.example"],
    right: ["labels.practice"],
    below: ["labels.choice"],
  },
  {
    slotId: "labels.practice",
    above: ["labels.example"],
    left: ["labels.setting"],
    below: ["labels.choice"],
  },
  {
    slotId: "labels.choice",
    above: ["labels.setting", "labels.practice"],
    below: ["stops.0.label", "stops.1.label"],
  },
  {
    slotId: "stops.0.label",
    above: ["labels.choice"],
    right: ["stops.1.label"],
  },
  {
    slotId: "stops.1.label",
    above: ["labels.choice"],
    left: ["stops.0.label"],
  },
  { slotId: "people.learner", right: ["people.companion"] },
  { slotId: "people.companion", left: ["people.learner"] },
];

/**
 * Declares symmetric directional clearance relations between header, stop,
 * people, and optional practice-strip action slots.
 */
export function getRehearsalClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ...STATIC_RELATIONS,
    ...(input.showPracticeStrip
      ? [
          { slotId: "stops.0.actionLabel", right: ["stops.1.actionLabel"] },
          { slotId: "stops.1.actionLabel", left: ["stops.0.actionLabel"] },
        ]
      : []),
  ];
}
