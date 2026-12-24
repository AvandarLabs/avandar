import { prop, propEq } from "@avandar/utils";
import { CREDIT, ENVELOPE, POOL } from "../fundingStage.constants";
import { getAllocationIdentitiesFromInput } from "../getAllocationIdentitiesFromInput";
import { getEnvelopesFromInput } from "./getEnvelopesFromInput";
import type { Point } from "../fundingRoute/fundingRoute";
import type { Input } from "../PooledDonorAllocation.schema";

type Identity = ReturnType<typeof getAllocationIdentitiesFromInput>[number];

/** One credit with every place it comes to rest at after its tray. */
export type CreditSeat = {
  identity: Identity;
  /** In the pool. */
  cell: Point;
  /** Over the envelope of its request, or undefined if it stays. */
  landing: Point | undefined;
};

/** The credits of one request, or the ones that stay in the pool. */
type Group = { requestId: string | null; members: Identity[] };

function _getNumColumns({ members }: Readonly<Group>): number {
  const { length } = members;
  return length > POOL.mostInARow ? Math.ceil(length / 2) : length;
}

/** The column and row of each credit within its group, columns first. */
function _getSpots(group: Readonly<Group>): Array<{ x: number; y: number }> {
  const numRows = group.members.length > POOL.mostInARow ? 2 : 1;
  return group.members.map((_, index) => {
    return {
      x: Math.floor(index / numRows) * CREDIT.pitch,
      y: -(index % numRows) * POOL.rowPitch,
    };
  });
}

/** Where each group starts when they lie in the pool in this order. */
function _getStarts(groups: readonly Group[]): number[] {
  return groups.map((_, index) => {
    const numBefore = groups.slice(0, index).reduce((sum, group) => {
      return sum + _getNumColumns(group);
    }, 0);
    return POOL.firstX + numBefore * CREDIT.pitch + index * POOL.groupGap;
  });
}

/** How many pairs of credits have to cross each other's way in the pool. */
function _getNumCrossings(groups: readonly Group[]): number {
  const donors = groups.flatMap(({ members }) => {
    return members.map(prop("donorIndex"));
  });
  return donors.reduce((sum, donor, index) => {
    const numAhead = donors.slice(0, index).filter((other) => {
      return other > donor;
    }).length;
    return sum + numAhead;
  }, 0);
}

/**
 * The groups from left to right. Requests lie in the order of their
 * envelopes, so that no batch passes one that has landed. What stays in the
 * pool lies where the fewest credits have to cross on their way in.
 */
function _getOrderedGroups(input: Readonly<Input>): Group[] {
  const identities = getAllocationIdentitiesFromInput(input);
  const [staying, ...funded] = [null, ...input.requests.map(prop("id"))].map(
    (requestId) => {
      const members = identities.filter(propEq("requestId", requestId));
      return { requestId, members };
    },
  );
  const requested = funded.filter(({ members }) => {
    return members.length > 0;
  });
  if (staying.members.length === 0) {
    return requested;
  }
  const orders = Array.from({ length: requested.length + 1 }, (_, index) => {
    const place = requested.length - index;
    return [...requested.slice(0, place), staying, ...requested.slice(place)];
  });
  return orders.reduce((best, order) => {
    return _getNumCrossings(order) < _getNumCrossings(best) ? order : best;
  });
}

/**
 * Where every credit lies in the pool and at last. A batch keeps its shape
 * from the pool to its envelope, so it can be moved as one.
 */
export function getCreditSeatsFromInput(input: Readonly<Input>): CreditSeat[] {
  const envelopes = getEnvelopesFromInput(input);
  const groups = _getOrderedGroups(input);
  const starts = _getStarts(groups);
  return groups.flatMap((group, groupIndex) => {
    const envelope = envelopes.find((_, index) => {
      return input.requests[index].id === group.requestId;
    });
    const spots = _getSpots(group);
    return group.members.map((identity, index) => {
      const { x, y } = spots[index];
      return {
        identity,
        cell: { x: starts[groupIndex] + x, y: POOL.lowestY + y },
        landing: envelope && {
          x: envelope.x + ENVELOPE.firstX + x,
          y: envelope.top - ENVELOPE.rise + y,
        },
      };
    });
  });
}
