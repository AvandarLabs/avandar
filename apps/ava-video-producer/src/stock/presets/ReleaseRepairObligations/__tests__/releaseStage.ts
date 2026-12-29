import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { ReleaseRepairObligations } from "../ReleaseRepairObligations";
import { DEFAULT_INPUT, fixtures } from "../ReleaseRepairObligations.fixtures";
import { inputSchema, type Input } from "../ReleaseRepairObligations.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const releaseStage = makeMarkedStage<Input>({
  presetId: "release-repair-obligations",
  Preset: ReleaseRepairObligations,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

function _getIssue(
  issue: Partial<Input["issues"][number]> & { id: string },
): Input["issues"][number] {
  return {
    label: `Point ${issue.id}`,
    state: "open",
    releaseRole: "follow-up",
    owner: `Owner ${issue.id}`,
    dueLabel: `Date ${issue.id}`,
    ...issue,
  };
}

/** Two follow-ups, a hidden resolved point and a blocker, on notches. */
const MIXED: Input = {
  ...DEFAULT_INPUT,
  issues: [
    _getIssue({ id: "one" }),
    _getIssue({ id: "two", state: "resolved" }),
    _getIssue({ id: "three", releaseRole: "blocking" }),
    _getIssue({ id: "four" }),
  ],
  showResolvedIssues: false,
  issueMarks: "margin-notches",
};

const DENSE = _getFixture("dense");

/** Inputs by what is open, what holds the page back, and how it is marked. */
export const RELEASE_INPUTS = {
  /** One follow-up is open, so the page goes out. */
  default: DEFAULT_INPUT,
  /** One resolved point without an owner or a date, and hidden. */
  minimum: _getFixture("minimum"),
  /** Four open follow-ups. */
  dense: DENSE,
  /** A blocker holds the page. */
  changed: _getFixture("changed"),
  blocked: {
    ...DEFAULT_INPUT,
    issues: [
      { ...DEFAULT_INPUT.issues[0], state: "open" },
      DEFAULT_INPUT.issues[1],
    ],
  },
  mixed: MIXED,
  /** The page goes out, with resolved points between the open ones. */
  mixedShared: {
    ...MIXED,
    issues: MIXED.issues.map((issue) => {
      return issue.releaseRole === "blocking"
        ? { ...issue, state: "resolved" }
        : issue;
    }),
    showResolvedIssues: true,
  },
  denseMixed: {
    ...DENSE,
    issues: DENSE.issues.map((issue, index) => {
      return index === 1 ? { ...issue, state: "resolved" } : issue;
    }),
    issueMarks: "margin-notches",
  },
  allResolved: {
    ...DEFAULT_INPUT,
    issues: DEFAULT_INPUT.issues.map((issue) => {
      return { ...issue, state: "resolved", owner: "", dueLabel: "" };
    }),
  },
  customReady: {
    ...DEFAULT_INPUT,
    labels: { ...DEFAULT_INPUT.labels, ready: "Cleared for the team" },
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const RELEASE_NAMES = Object.keys(RELEASE_INPUTS) as Array<
  keyof typeof RELEASE_INPUTS
>;

/** Whether an open point keeps the page here, shown or not. */
export function isBlocked({ issues }: Input): boolean {
  return issues.some(({ state, releaseRole }) => {
    return state === "open" && releaseRole === "blocking";
  });
}

/** The open points that have an owner and a date, in their own order. */
export function getFollowUps({ issues }: Input): Input["issues"] {
  return issues.filter(({ state, releaseRole }) => {
    return state === "open" && releaseRole === "follow-up";
  });
}

/** A label on one frame: how solid it is and where its letters are. */
export type SeenLabel = Box & { opacity: number };

/** Every place where a text is painted, from the top down. */
export function getLabels({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): SeenLabel[] {
  return getDrawnStockPaintFromMarkup(releaseStage.drawShot(shot))
    .texts.filter(({ label }) => {
      return label === text;
    })
    .map((drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0];
      return { left, top, right, bottom, opacity };
    })
    .sort((one, other) => {
      return one.top - other.top;
    });
}
