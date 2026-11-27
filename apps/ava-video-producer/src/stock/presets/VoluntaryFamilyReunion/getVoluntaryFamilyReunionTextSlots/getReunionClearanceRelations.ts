import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../VoluntaryFamilyReunion.schema";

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

function _getMemberSlotIds(input: Readonly<Input>): string[] {
  if (!input.showMemberLabels) {
    return [];
  }
  return input.groups.flatMap((group, groupIndex) => {
    return group.members.map((_member, index) => {
      return `groups.${groupIndex}.members.${index}.label`;
    });
  });
}

/**
 * Returns symmetric, transitively closed text-to-text clearance relations
 * across headings, invitation cards, optional moving member labels, and the
 * scenario caption.
 */
export function getReunionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map = new Map<string, NeighborSets>();
  const memberIds = _getMemberSlotIds(input);
  _linkPairs(
    map,
    ["meetingLabel"],
    ["groups.0.label", "groups.1.label", ...memberIds, "scenarioCaption"],
    "vertical",
  );
  _linkPairs(
    map,
    ["groups.0.label", "groups.1.label"],
    [...memberIds, "scenarioCaption"],
    "vertical",
  );
  _linkChain(map, ["groups.0.label", "groups.1.label"], "horizontal");
  _linkChain(
    map,
    ["invitations.0.heading", "invitations.0.acceptance"],
    "vertical",
  );
  _linkChain(
    map,
    ["invitations.1.heading", "invitations.1.acceptance"],
    "vertical",
  );
  _linkChain(map, memberIds, "horizontal");
  _linkPairs(map, memberIds, ["scenarioCaption"], "vertical");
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
