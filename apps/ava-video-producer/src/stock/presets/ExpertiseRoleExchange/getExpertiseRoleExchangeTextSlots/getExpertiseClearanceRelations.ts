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

function _buildAttributionRowRelations(
  input: Readonly<Input>,
  topicIndex: 0 | 1,
): StockTextNeighbors[] {
  const role0 = input.showJobRoles ? ["people.0.roleLabel"] : [];
  const role1 = input.showJobRoles ? ["people.1.roleLabel"] : [];
  const prior = (column: string): string[] => {
    return topicIndex === 1 ? [`topics.0.${column}`] : [];
  };
  const nextRow = (column: string): string[] => {
    return topicIndex === 0 ? [`topics.1.${column}`] : [];
  };
  const leftAbove = ["labels.example", "people.0.label", ...role0];
  const rightAbove = ["labels.example", "people.1.label", ...role1];
  return [
    {
      slotId: `topics.${topicIndex}.attribution`,
      above: [...leftAbove, ...LEFT_STATUS, ...prior("attribution")],
      right: [
        `topics.${topicIndex}.expert`,
        `topics.${topicIndex}.demonstrates`,
      ],
      below: [...nextRow("attribution"), "closingLabel"],
    },
    {
      slotId: `topics.${topicIndex}.expert`,
      above: [
        ...leftAbove,
        "people.1.label",
        ...role1,
        ...ACTIVE_TOPICS,
        ...prior("expert"),
      ],
      left: [`topics.${topicIndex}.attribution`],
      right: [`topics.${topicIndex}.demonstrates`],
      below: [...nextRow("expert"), "closingLabel"],
    },
    {
      slotId: `topics.${topicIndex}.demonstrates`,
      above: [...rightAbove, ...RIGHT_STATUS, ...prior("demonstrates")],
      left: [`topics.${topicIndex}.attribution`, `topics.${topicIndex}.expert`],
      below: [...nextRow("demonstrates"), "closingLabel"],
    },
  ];
}

function _buildAttributionRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._buildAttributionRowRelations(input, 0),
    ..._buildAttributionRowRelations(input, 1),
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
    ..._buildAttributionRelations(input),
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
