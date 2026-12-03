import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

/**
 * Returns symmetric vertical clearance relations inside each approach card and
 * between the foundation label and shared principle in `shared-foundation`.
 */
export function getFoundationClearanceRelations(): StockTextNeighbors[] {
  return [
    { slotId: "approaches.0.label", below: ["approaches.0.distinction"] },
    { slotId: "approaches.0.distinction", above: ["approaches.0.label"] },
    { slotId: "approaches.1.label", below: ["approaches.1.distinction"] },
    { slotId: "approaches.1.distinction", above: ["approaches.1.label"] },
    { slotId: "foundationLabel", below: ["sharedPrinciple"] },
    { slotId: "sharedPrinciple", above: ["foundationLabel"] },
  ];
}
