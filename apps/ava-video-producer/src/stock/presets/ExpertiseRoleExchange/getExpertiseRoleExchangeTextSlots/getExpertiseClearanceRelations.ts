import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ExpertiseRoleExchange.schema";

const ACTIVE_TOPICS = ["topics.0.active", "topics.1.active"] as const;
const LEFT_STATUS = ["people.0.demonstrates", "people.0.learns"] as const;
const RIGHT_STATUS = ["people.1.demonstrates", "people.1.learns"] as const;

function _buildExampleRelation(input: Readonly<Input>): StockTextNeighbors {
  const role0 = input.showJobRoles ? ["people.0.roleLabel"] : [];
  const role1 = input.showJobRoles ? ["people.1.roleLabel"] : [];
  return {
    slotId: "labels.example",
    below: [
      "people.0.label",
      "people.1.label",
      ...role0,
      ...role1,
      ...ACTIVE_TOPICS,
      ...LEFT_STATUS,
      ...RIGHT_STATUS,
      "topics.0.attribution",
      "topics.0.expert",
      "topics.0.demonstrates",
      "closingLabel",
    ],
  };
}

function _buildExampleAndNameRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const role0 = input.showJobRoles ? ["people.0.roleLabel"] : [];
  const role1 = input.showJobRoles ? ["people.1.roleLabel"] : [];
  return [
    _buildExampleRelation(input),
    {
      slotId: "people.0.label",
      above: ["labels.example"],
      right: ["people.1.label", ...role1],
      below: [
        ...role0,
        ...ACTIVE_TOPICS,
        ...LEFT_STATUS,
        "topics.0.attribution",
        "topics.0.expert",
      ],
    },
    {
      slotId: "people.1.label",
      above: ["labels.example"],
      left: ["people.0.label", ...role0],
      below: [
        ...role1,
        ...ACTIVE_TOPICS,
        ...RIGHT_STATUS,
        "topics.0.expert",
        "topics.0.demonstrates",
      ],
    },
  ];
}

function _buildRoleLabelRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  if (!input.showJobRoles) {
    return [];
  }
  return [
    {
      slotId: "people.0.roleLabel",
      above: ["labels.example", "people.0.label"],
      right: ["people.1.label", "people.1.roleLabel"],
      below: [...ACTIVE_TOPICS, ...LEFT_STATUS, "topics.0.attribution"],
    },
    {
      slotId: "people.1.roleLabel",
      above: ["labels.example", "people.1.label"],
      left: ["people.0.label", "people.0.roleLabel"],
      below: [...ACTIVE_TOPICS, ...RIGHT_STATUS, "topics.0.demonstrates"],
    },
  ];
}

function _buildMidAndPhaseRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const role0 = input.showJobRoles ? ["people.0.roleLabel"] : [];
  const role1 = input.showJobRoles ? ["people.1.roleLabel"] : [];
  const activeSlots: StockTextNeighbors[] = ACTIVE_TOPICS.map((slotId) => {
    return {
      slotId,
      above: [
        "labels.example",
        "people.0.label",
        "people.1.label",
        ...role0,
        ...role1,
      ],
      below: ["topics.0.expert", "topics.1.expert", "closingLabel"],
    };
  });
  const leftPhase: StockTextNeighbors[] = LEFT_STATUS.map((slotId) => {
    return {
      slotId,
      above: ["labels.example", "people.0.label", ...role0],
      right: [...RIGHT_STATUS],
      below: ["topics.0.attribution", "topics.1.attribution", "closingLabel"],
    };
  });
  const rightPhase: StockTextNeighbors[] = RIGHT_STATUS.map((slotId) => {
    return {
      slotId,
      above: ["labels.example", "people.1.label", ...role1],
      left: [...LEFT_STATUS],
      below: ["topics.0.demonstrates", "topics.1.demonstrates", "closingLabel"],
    };
  });
  return [...activeSlots, ...leftPhase, ...rightPhase];
}

function _buildAttributionRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "topics.0.attribution",
      above: [...LEFT_STATUS],
      right: ["topics.0.expert", "topics.0.demonstrates"],
      below: ["topics.1.attribution", "closingLabel"],
    },
    {
      slotId: "topics.0.expert",
      above: [...ACTIVE_TOPICS],
      left: ["topics.0.attribution"],
      right: ["topics.0.demonstrates"],
      below: ["topics.1.expert", "closingLabel"],
    },
    {
      slotId: "topics.0.demonstrates",
      above: [...RIGHT_STATUS],
      left: ["topics.0.attribution", "topics.0.expert"],
      below: ["topics.1.demonstrates", "closingLabel"],
    },
    {
      slotId: "topics.1.attribution",
      above: [...LEFT_STATUS, "topics.0.attribution"],
      right: ["topics.1.expert", "topics.1.demonstrates"],
      below: ["closingLabel"],
    },
    {
      slotId: "topics.1.expert",
      above: [...ACTIVE_TOPICS, "topics.0.expert"],
      left: ["topics.1.attribution"],
      right: ["topics.1.demonstrates"],
      below: ["closingLabel"],
    },
    {
      slotId: "topics.1.demonstrates",
      above: [...RIGHT_STATUS, "topics.0.demonstrates"],
      left: ["topics.1.attribution", "topics.1.expert"],
      below: ["closingLabel"],
    },
  ];
}

/**
 * Builds transitive directional text-to-text clearance chains across every
 * coexisting `expertise-role-exchange` slot.
 */
export function getExpertiseClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._buildExampleAndNameRelations(input),
    ..._buildRoleLabelRelations(input),
    ..._buildMidAndPhaseRelations(input),
    ..._buildAttributionRelations(),
    {
      slotId: "closingLabel",
      above: [
        ...LEFT_STATUS,
        ...ACTIVE_TOPICS,
        ...RIGHT_STATUS,
        "topics.0.attribution",
        "topics.0.expert",
        "topics.0.demonstrates",
        "topics.1.attribution",
        "topics.1.expert",
        "topics.1.demonstrates",
      ],
    },
  ];
}
