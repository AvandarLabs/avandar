import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ReferralConsentWithdrawal } from "../ReferralConsentWithdrawal";
import { DEFAULT_INPUT, fixtures } from "../ReferralConsentWithdrawal.fixtures";
import { inputSchema, type Input } from "../ReferralConsentWithdrawal.schema";

/** One frame of an input, Classic and the default input unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws the preset under every theme its tests use. */
export const consentStage = makeCardStage<Input>({
  presetId: "referral-consent-withdrawal",
  Preset: ReferralConsentWithdrawal,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl"],
});

const THREE_TEAMS: Input["permissions"] = [
  {
    id: "housing",
    recipient: "Demo housing team",
    purpose: "Discuss a referral",
    withdrawn: true,
  },
  {
    id: "learning",
    recipient: "Demo learning team",
    purpose: "Arrange a visit",
    withdrawn: false,
  },
  {
    id: "health",
    recipient: "Demo health team",
    purpose: "Share a phone number",
    withdrawn: false,
  },
];

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

/** Inputs by the story each one tells. */
export const CONSENT_INPUTS = {
  default: DEFAULT_INPUT,
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  /** Another order, and two contacts on the one stopped permission. */
  shared: {
    ...DEFAULT_INPUT,
    permissions: THREE_TEAMS,
    plannedContacts: [
      {
        id: "visit",
        permissionId: "learning",
        label: "Prepared visit request",
      },
      { id: "call", permissionId: "housing", label: "Prepared phone call" },
      { id: "letter", permissionId: "housing", label: "Prepared letter" },
    ],
  },
  /** Everything stops, in another order than the permissions. */
  threeStopped: {
    ...DEFAULT_INPUT,
    permissions: THREE_TEAMS.map((permission) => {
      return { ...permission, withdrawn: true };
    }),
    plannedContacts: [
      { id: "check", permissionId: "health", label: "Prepared health check" },
      { id: "call", permissionId: "housing", label: "Prepared phone call" },
      {
        id: "visit",
        permissionId: "learning",
        label: "Prepared visit request",
      },
    ],
  },
  /** No recipient, but a purpose that may be shown. */
  purposeOnly: {
    ...DEFAULT_INPUT,
    permissions: DEFAULT_INPUT.permissions.map((permission) => {
      return { ...permission, recipient: "" };
    }),
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const CONSENT_NAMES = Object.keys(CONSENT_INPUTS) as Array<
  keyof typeof CONSENT_INPUTS
>;

const DRAWN = new Map<string, string>();
const INK = new Map<string, Ink[]>();

/** Draws one frame, or returns it if it has been drawn before. */
export function drawConsent({
  input = DEFAULT_INPUT,
  frame,
  themeName = "classic",
}: Readonly<Shot>): string {
  const key = JSON.stringify([frame, themeName, input]);
  const drawn =
    DRAWN.get(key) ?? consentStage.draw({ input, frame, themeName });
  DRAWN.set(key, drawn);
  return drawn;
}

/** The ink of a drawn frame. Tests ask for many marks of the same one. */
function _getInk(markup: string): Ink[] {
  const ink = INK.get(markup) ?? getPaintedInkFromMarkup(markup);
  INK.set(markup, ink);
  return ink;
}

type GetSpanOptions = {
  first: number;
  gap: number;
  /** In frames of Classic. */
  duration: number;
  place: number;
  themeName?: string;
};

/**
 * The frames between which something moves, worked out from the brief: a
 * place in line, the frames from one to the next, and the theme's pace.
 */
export function getSpan({
  first,
  gap,
  duration,
  place,
  themeName = "classic",
}: Readonly<GetSpanOptions>): { from: number; to: number } {
  const { scale, scaleStagger } = consentStage.getMotion(themeName);
  const numFrames = Math.min(gap, scale(duration));
  const step = Math.min(gap, Math.max(scaleStagger(gap) || 0, numFrames));
  return { from: first + place * step, to: first + place * step + numFrames };
}

/** The ink that carries a `data-*` name, or a value of it. */
export function getMarkedInk({
  name,
  value,
  ...shot
}: Readonly<Shot & Readonly<{ name: string; value?: string }>>): Ink[] {
  return _getInk(drawConsent(shot)).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** The box around that ink, or undefined when nothing is painted. */
export function getMarkedBox(
  options: Parameters<typeof getMarkedInk>[0],
): Box | undefined {
  return getUnion(getMarkedInk(options));
}

/** The words that stand on one contact's card. */
export function getWordsOnCard({
  contactId,
  ...shot
}: Readonly<Shot & Readonly<{ contactId: string }>>): string[] {
  const card = getMarkedBox({
    ...shot,
    name: "data-contact-card",
    value: contactId,
  })!;
  return getWordsFromMarkup(drawConsent(shot))
    .filter(({ left, top }) => {
      return (
        left > card.left &&
        left < card.right &&
        top > card.top &&
        top < card.bottom
      );
    })
    .map(({ label }) => {
      return label;
    });
}
