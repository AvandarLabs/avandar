import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../VaccinationSessionBalance.schema";

type NeighborSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _ensureEntry(
  map: Map<string, NeighborSets>,
  slotId: string,
): NeighborSets {
  const existing = map.get(slotId);
  if (existing) {
    return existing;
  }
  const created: NeighborSets = {
    above: new Set<string>(),
    below: new Set<string>(),
    left: new Set<string>(),
    right: new Set<string>(),
  };
  map.set(slotId, created);
  return created;
}

function _linkPairs(
  map: Map<string, NeighborSets>,
  firstIds: readonly string[],
  secondIds: readonly string[],
  axis: "vertical" | "horizontal",
): void {
  firstIds.forEach((firstId) => {
    const first = _ensureEntry(map, firstId);
    secondIds.forEach((secondId) => {
      if (firstId === secondId) {
        return;
      }
      const second = _ensureEntry(map, secondId);
      if (axis === "vertical") {
        first.below.add(secondId);
        second.above.add(firstId);
      } else {
        first.right.add(secondId);
        second.left.add(firstId);
      }
    });
  });
}

function _linkChain(
  map: Map<string, NeighborSets>,
  ids: readonly string[],
  axis: "vertical" | "horizontal",
): void {
  ids.forEach((firstId, index) => {
    _linkPairs(map, [firstId], ids.slice(index + 1), axis);
  });
}

function _addVerticalChains(
  map: Map<string, NeighborSets>,
  input: Readonly<Input>,
): void {
  const equationIds = input.showEquation
    ? ["copy.unit", "totals.equation"]
    : [];
  const peopleIds = input.showPeopleTotal
    ? ["copy.people", "totals.people"]
    : [];
  const leftRecipients = input.recipients.flatMap((_recipient, index) => {
    return index % 2 === 0 ? [`recipients.${index}.label`] : [];
  });
  const rightRecipients = input.recipients.flatMap((_recipient, index) => {
    return index % 2 === 1 ? [`recipients.${index}.label`] : [];
  });
  _linkChain(map, ["sceneLabel", "copy.opening", ...equationIds], "vertical");
  _linkChain(
    map,
    ["sceneLabel", "copy.administered", ...leftRecipients, ...equationIds],
    "vertical",
  );
  _linkChain(
    map,
    ["sceneLabel", "copy.administered", ...rightRecipients, ...peopleIds],
    "vertical",
  );
  _linkChain(
    map,
    ["sceneLabel", "copy.remaining", "copy.discarded", ...peopleIds],
    "vertical",
  );
}

function _addHorizontalChains(
  map: Map<string, NeighborSets>,
  input: Readonly<Input>,
): void {
  _linkChain(
    map,
    ["copy.opening", "copy.administered", "copy.remaining"],
    "horizontal",
  );
  const recipientCount = input.recipients.length;
  [0, 1, 2].forEach((row) => {
    const leftId =
      row * 2 < recipientCount ? [`recipients.${row * 2}.label`] : [];
    const rightId =
      row * 2 + 1 < recipientCount ? [`recipients.${row * 2 + 1}.label`] : [];
    const discardedId = row === 1 ? ["copy.discarded"] : [];
    _linkChain(map, [...leftId, ...rightId, ...discardedId], "horizontal");
  });
  if (input.showEquation && input.showPeopleTotal) {
    _linkChain(map, ["copy.unit", "copy.people"], "horizontal");
    _linkChain(map, ["totals.equation", "totals.people"], "horizontal");
  }
}

/**
 * Returns symmetric, transitively closed text-to-text clearance relations
 * across headings, recipient labels, and optional balancing totals.
 */
export function getSessionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map = new Map<string, NeighborSets>();
  _addVerticalChains(map, input);
  _addHorizontalChains(map, input);
  return [...map.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: sets.above.size > 0 ? [...sets.above] : undefined,
      below: sets.below.size > 0 ? [...sets.below] : undefined,
      left: sets.left.size > 0 ? [...sets.left] : undefined,
      right: sets.right.size > 0 ? [...sets.right] : undefined,
    };
  });
}
