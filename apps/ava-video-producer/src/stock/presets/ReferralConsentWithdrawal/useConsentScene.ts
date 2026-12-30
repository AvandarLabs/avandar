import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getRowTop, SLIP } from "./consentLayoutHelpers";
import {
  getParticipantFromScene,
  getWorkerFromScene,
  type ConsentPerson,
} from "./consentPeopleHelpers";
import { getConsentSchedule, type Span } from "./getConsentSchedule";
import type { Input } from "./ReferralConsentWithdrawal.schema";

/** The words a planned contact can carry. */
export type ContactStatus = "permitted" | "withdrawn" | "held";

/** A permission slip on one frame. */
export type SlipPose = {
  index: number;
  permission: Input["permissions"][number];
  /** From 0, the permitted face, to 1, the withdrawn one. */
  turn: number;
  isTurning: boolean;
  /** Whether the withdrawn face is up. */
  isWithdrawn: boolean;
  /** Its height on the stage, which shrinks while it turns. */
  top: number;
  height: number;
};

/** A planned contact on one frame. */
export type ContactPose = {
  index: number;
  contact: Input["plannedContacts"][number];
  slip: SlipPose;
  x: number;
  isMoving: boolean;
  status: ContactStatus;
};

/** Everything that moves on one frame. */
export type ConsentScene = {
  slips: SlipPose[];
  contacts: ContactPose[];
  participant: ConsentPerson;
  worker: ConsentPerson;
};

/** The thinnest a slip is drawn while it stands on edge. */
const EDGE_SHARE = 0.12;

function _isDuring({ frame, span }: { frame: number; span?: Span }): boolean {
  return span !== undefined && frame >= span.from && frame <= span.to;
}

type GetSlipOptions = {
  frame: number;
  index: number;
  permission: SlipPose["permission"];
  span: Span | undefined;
  easing: (progress: number) => number;
};

function _getSlip({
  frame,
  index,
  permission,
  span,
  easing,
}: Readonly<GetSlipOptions>): SlipPose {
  const turn = span ? getSteadyProgress({ frame, ...span, easing }) : 0;
  const share = EDGE_SHARE + (1 - EDGE_SHARE) * Math.abs(2 * turn - 1);
  return {
    index,
    permission,
    turn,
    isTurning: _isDuring({ frame, span }),
    isWithdrawn: turn > 0.5,
    top: getRowTop(index) + ((1 - share) * SLIP.height) / 2,
    height: share * SLIP.height,
  };
}

type GetContactOptions = {
  frame: number;
  index: number;
  contact: ContactPose["contact"];
  slip: SlipPose;
  span: Span | undefined;
  easing: (progress: number) => number;
};

function _getContact({
  frame,
  index,
  contact,
  slip,
  span,
  easing,
}: Readonly<GetContactOptions>): ContactPose {
  const aside = span ? getSteadyProgress({ frame, ...span, easing }) : 0;
  const stopped = aside === 1 ? "held" : "withdrawn";
  return {
    index,
    contact,
    slip,
    x: Motion.mix({ t: aside, from: CARD.readyX, to: CARD.heldX }),
    isMoving: _isDuring({ frame, span }),
    status: slip.isWithdrawn ? stopped : "permitted",
  };
}

/**
 * Where the slips, the contacts and both people are on a frame. Read once by
 * `ReferralConsentWithdrawal`, so a link, a hand and a card can never
 * disagree about whether a permission is still given.
 */
export function useConsentScene({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ConsentScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { turns, slides } = getConsentSchedule({ input, motion });
  const slips = input.permissions.map((permission, index) => {
    return _getSlip({
      frame,
      index,
      permission,
      span: turns.get(permission.id),
      easing: motion.entrance.easing,
    });
  });
  const contacts = input.plannedContacts.map((contact, index) => {
    return _getContact({
      frame,
      index,
      contact,
      slip: slips.find(({ permission }) => {
        return permission.id === contact.permissionId;
      })!,
      span: slides.get(contact.id),
      easing: motion.travel.easing,
    });
  });
  const options = { frame, turns, slides, slips, contacts };
  return {
    slips,
    contacts,
    participant: getParticipantFromScene(options),
    worker: getWorkerFromScene({
      ...options,
      easing: motion.travel.easing,
    }),
  };
}
