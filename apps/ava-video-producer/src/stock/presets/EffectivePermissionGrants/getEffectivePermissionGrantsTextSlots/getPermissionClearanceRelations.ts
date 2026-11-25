import { getEffectiveRoleFromInput } from "../getEffectiveRoleFromInput";
import { PermissionRoles } from "../PermissionRoles";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { PermissionFramePose } from "../EffectivePermissionGrantsTextGeometry";

type ClearanceOptions = {
  input: Input;
  timeline: readonly PermissionFramePose[];
};

type HeaderRelationsOptions = {
  restricted: boolean;
  restrictedIds: readonly string[];
  verdictId: string;
};

const RANK_TOP_DOWN = [
  "labels.admin",
  "labels.editor",
  "labels.viewer",
  "labels.none",
] as const;

function _getCoexistingGrantIds(
  input: Readonly<Input>,
  timeline: readonly PermissionFramePose[],
  predicate: (pose: Readonly<PermissionFramePose>) => boolean,
): string[] {
  return input.grants.flatMap((_grant, index) => {
    const coexists = timeline.some((pose) => {
      return predicate(pose) && pose.grants[index].labelVisible;
    });
    return coexists ? [`grants.${index}.label`] : [];
  });
}

function _buildHeaderRelations({
  restricted,
  restrictedIds,
  verdictId,
}: Readonly<HeaderRelationsOptions>): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.resource",
      below: [
        ...restrictedIds,
        "requiredRole.label",
        ...RANK_TOP_DOWN,
        verdictId,
      ],
    },
    ...(restricted
      ? [
          {
            slotId: "restricted.notice",
            above: ["labels.resource"],
            right: ["requiredRole.label"],
            below: [...RANK_TOP_DOWN, verdictId],
          },
        ]
      : []),
    {
      slotId: "requiredRole.label",
      above: ["labels.resource"],
      left: restrictedIds,
      below: ["result.label", verdictId],
    },
  ];
}

function _buildRankRelations(
  restrictedIds: readonly string[],
  grantIds: readonly string[],
  verdictId: string,
): StockTextNeighbors[] {
  return RANK_TOP_DOWN.map((slotId, index) => {
    return {
      slotId,
      above: [
        "labels.resource",
        ...restrictedIds,
        ...RANK_TOP_DOWN.slice(0, index),
      ],
      below: [...RANK_TOP_DOWN.slice(index + 1), verdictId],
      ...(slotId === "labels.none"
        ? { right: [...grantIds, "result.label"] }
        : {}),
    };
  });
}

function _buildGrantRelations(
  grantIds: readonly string[],
  withResult: readonly string[],
  withVerdict: readonly string[],
  verdictId: string,
): StockTextNeighbors[] {
  const withResultSet = new Set(withResult);
  const withVerdictSet = new Set(withVerdict);
  return grantIds.map((slotId, index) => {
    const hasResult = withResultSet.has(slotId);
    const hasVerdict = withVerdictSet.has(slotId);
    return {
      slotId,
      left: ["labels.none", ...grantIds.slice(0, index)],
      right: [
        ...grantIds.slice(index + 1),
        ...(hasResult ? ["result.label"] : []),
      ],
      ...(hasVerdict ? { below: [verdictId] } : {}),
    };
  });
}

/**
 * Builds transitive directional text-to-text clearance chains across all
 * coexisting `effective-permission-grants` slots.
 */
export function getPermissionClearanceRelations({
  input,
  timeline,
}: Readonly<ClearanceOptions>): StockTextNeighbors[] {
  const effective = getEffectiveRoleFromInput(input);
  const isAllowed =
    PermissionRoles.rank[effective] >= PermissionRoles.rank[input.requiredRole];
  const verdictId = isAllowed ? "labels.allowed" : "labels.denied";
  const restrictedIds = input.restricted ? ["restricted.notice"] : [];
  const grantIds = input.grants.map((_grant, index) => {
    return `grants.${index}.label`;
  });
  const withResult = _getCoexistingGrantIds(input, timeline, (pose) => {
    return pose.resultLinkVisible;
  });
  const withVerdict = _getCoexistingGrantIds(input, timeline, (pose) => {
    return pose.verdictVisible;
  });
  return [
    ..._buildHeaderRelations({
      restricted: input.restricted,
      restrictedIds,
      verdictId,
    }),
    ..._buildRankRelations(restrictedIds, grantIds, verdictId),
    ..._buildGrantRelations(grantIds, withResult, withVerdict, verdictId),
    {
      slotId: "result.label",
      above: ["labels.resource", "requiredRole.label"],
      left: ["labels.none", ...withResult],
      below: [verdictId],
    },
    {
      slotId: verdictId,
      above: [
        "labels.resource",
        ...restrictedIds,
        "requiredRole.label",
        ...RANK_TOP_DOWN,
        ...withVerdict,
        "result.label",
      ],
    },
  ];
}
