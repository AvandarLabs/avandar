import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../DashboardSlotAssembly.schema";

function _getWidgetRelations(
  widgetIndex: number,
  numLines: number,
): StockTextNeighbors[] {
  const titleId = `widgets.${widgetIndex}.title`;
  const lineIds = Array.from({ length: numLines }, (_unused, lineIndex) => {
    return `widgets.${widgetIndex}.lines.${lineIndex}`;
  });
  const orderedIds = [titleId, ...lineIds];
  return orderedIds.map((slotId, position) => {
    return {
      slotId,
      above: orderedIds.slice(0, position),
      below: orderedIds.slice(position + 1),
    };
  });
}

/**
 * Builds symmetric transitive vertical clearance chains for board/scope
 * headers and each widget panel's title and body lines.
 */
export function getDashboardClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const contextRelations: StockTextNeighbors[] = input.scopeLabel
    ? [
        { slotId: "boardTitle", below: ["scopeLabel"] },
        { slotId: "scopeLabel", above: ["boardTitle"] },
      ]
    : [];
  const widgetRelations = input.widgets.flatMap((widget, widgetIndex) => {
    return _getWidgetRelations(widgetIndex, widget.lines.length);
  });
  return [...contextRelations, ...widgetRelations];
}
