import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getReferralTimeline } from "../getReferralTimeline";
import {
  getLanesFromMarkup,
  getLedgerFromMarkup,
  getStateCount,
  REFERRAL_INPUTS,
  referralStage,
  TIMING_THEMES,
  type LaneReading,
} from "./referralStage";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

const { draw, makeElement } = referralStage;
const [SERVICE_X, CLINIC_X, DOCK_X, LAUNCH_X] = [650, 180, 228, 587];

/** The first frame from f10 on at which a lane is as asked, or no number. */
function _getFirstFrame({
  readings,
  lane,
  isTrue,
}: Readonly<{
  /** The lanes of consecutive frames, from f10 on. */
  readings: readonly LaneReading[][];
  lane: number;
  isTrue: (reading: LaneReading) => boolean;
}>): number {
  const index = readings.findIndex((lanes) => {
    return isTrue(lanes[lane]);
  });
  return index < 0 ? Number.NaN : index + 10;
}

/** The frames on which each referral arrives, answers and is closed. */
function _getContacts(input: Input) {
  const readings = Array.from({ length: 140 }, (_, index) => {
    return getLanesFromMarkup(draw({ frame: index + 10, input }));
  });
  return input.referrals.map((_referral, lane) => {
    return {
      attended: _getFirstFrame({
        readings,
        lane,
        isTrue: ({ state }) => {
          return state !== "waiting";
        },
      }),
      launched: _getFirstFrame({
        readings,
        lane,
        isTrue: ({ messageX }) => {
          return messageX !== undefined;
        },
      }),
      returned: _getFirstFrame({
        readings,
        lane,
        isTrue: propEq("state", "closed"),
      }),
    };
  });
}

/** Checks that all go one way from one reading to the next, and in turn. */
function _assertForward({
  lanes,
  before,
  where,
}: Readonly<{
  lanes: readonly LaneReading[];
  before: readonly LaneReading[];
  where: string;
}>): void {
  lanes.forEach(({ personX, messageX = LAUNCH_X }, lane) => {
    assert.ok(personX >= before[lane].personX - 1e-9, where);
    assert.ok(personX <= SERVICE_X, where);
    assert.ok(messageX <= (before[lane].messageX ?? LAUNCH_X) + 1e-9, where);
    assert.ok(messageX >= DOCK_X, where);
  });
  assert.ok(
    !(
      lanes.some(propEq("state", "waiting")) &&
      lanes.some(({ messageX }) => {
        return messageX !== undefined;
      })
    ),
    `${where}: in turn`,
  );
}

/** The ledger that states read off the lanes ask for. */
function _getExpectedLedger(lanes: readonly LaneReading[]) {
  const [waiting, open, closed] = ["waiting", "attendedOpen", "closed"].map(
    (state) => {
      return getStateCount(lanes, state);
    },
  );
  const total = lanes.length;
  return {
    waiting: String(waiting),
    attendedOpen: String(open),
    closed: String(closed),
    referrals: String(total),
    attendance: `${open + closed} / ${total}`,
    returned: `${closed} / ${total}`,
  };
}

test("each contact changes its own lane and only the count that names it", () => {
  Object.entries(REFERRAL_INPUTS).forEach(([name, input]) => {
    const read = (frame: number) => {
      const markup = draw({ frame, input });
      return {
        lanes: getLanesFromMarkup(markup),
        ledger: getLedgerFromMarkup(markup),
      };
    };
    Array.from({ length: 82 }, (_, index) => {
      return index + 38;
    }).reduce((before, frame) => {
      const where = `${name} f${frame}`;
      const now = read(frame);
      const changed = now.lanes.filter(({ state }, index) => {
        return state !== before.lanes[index].state;
      });
      assert.ok(changed.length <= 1, `${where}: one contact at a time`);
      now.lanes.forEach(({ state, personX, messageX }) => {
        assert.equal(state === "waiting", personX < SERVICE_X, where);
        assert.equal(state === "closed", messageX === DOCK_X, where);
      });
      assert.deepEqual(
        now.ledger,
        input.showLedger ? _getExpectedLedger(now.lanes) : {},
        where,
      );
      return now;
    }, read(37));
  });
});

test("Classic contacts stay in their windows with a still pause between", () => {
  const five = _getContacts(REFERRAL_INPUTS.fiveReturns);
  assert.deepEqual(
    five.map(({ attended }) => {
      return attended;
    }),
    [66, 69, 72, 75, 78],
  );
  assert.ok(five[0].launched - five[4].attended >= 6);
  five.forEach(({ returned }) => {
    assert.ok(returned <= 111, `Returned at ${returned}`);
  });
  const [first, second, third] = _getContacts(REFERRAL_INPUTS.default);
  assert.ok(first.launched >= 79 && first.returned <= 111);
  assert.ok(first.launched - second.attended >= 6);
  assert.ok(Number.isNaN(second.launched) && Number.isNaN(third.attended));
});

test("arrivals end by f78 and returns by f111 in every theme", () => {
  [1, 2, 3, 4, 5].forEach((count) => {
    TIMING_THEMES.forEach((themeName) => {
      const motion = referralStage.getMotion(themeName);
      const timeline = getReferralTimeline({
        referrals: REFERRAL_INPUTS.fiveReturns.referrals.slice(0, count),
        motion,
      });
      const shortest = Math.min(19, motion.scale(24)) - 1e-9;
      const arrivals = timeline.map(({ outbound }) => {
        return outbound?.contact ?? Number.NaN;
      });
      const returns = timeline.map(({ message }) => {
        return message?.contact ?? Number.NaN;
      });
      const where = `${themeName} ${count}: ${arrivals} and ${returns}`;
      assert.ok(Math.max(...arrivals) <= 78, where);
      assert.ok(Math.max(...returns) <= 111, where);
      const [firstMessage] = timeline;
      const launch = firstMessage.message?.start ?? Number.NaN;
      assert.ok(launch - Math.max(...arrivals) >= 6, where);
      timeline.forEach(({ outbound, message }) => {
        assert.ok(
          outbound && outbound.contact - outbound.start >= shortest,
          where,
        );
        assert.ok(
          message && message.contact - message.start >= shortest,
          where,
        );
      });
    });
  });
});

test("nobody and no message runs back or past its place in any theme", () => {
  const input = REFERRAL_INPUTS.fiveReturns;
  TIMING_THEMES.forEach((themeName) => {
    const frames = Array.from({ length: 320 }, (_, index) => {
      return 39 + index / 4;
    });
    const readings = frames.map((frame) => {
      return getLanesFromMarkup(draw({ frame, input, themeName }));
    });
    readings.slice(1).forEach((lanes, index) => {
      const where = `${themeName} f${frames[index + 1]}`;
      const before = readings[index];
      _assertForward({ lanes, before, where });
    });
    const contacts = ["waiting", "closed"].map((state) => {
      return [0, 1, 2, 3, 4].map((lane) => {
        const index = readings.findIndex((lanes) => {
          return (lanes[lane].state === state) === (state === "closed");
        });
        return frames[index];
      });
    });
    contacts.forEach((order, phase) => {
      const [latest, name] = phase === 0 ? [78, "arrival"] : [111, "return"];
      assert.ok(order[4] <= latest, `${themeName}: ${name} at ${order[4]}`);
    });
    contacts.forEach((order) => {
      order.slice(1).forEach((contact, index) => {
        assert.ok(contact - order[index] >= 1, `${themeName}: ${order}`);
      });
    });
    const hold = draw({ frame: 111, input, themeName });
    [111.25, 130, 167].forEach((frame) => {
      assert.equal(draw({ frame, input, themeName }), hold, themeName);
    });
    assert.doesNotMatch(hold, /NaN|Infinity/);
  });
});

test("nothing shows before its cue at any quarter frame in any theme", () => {
  TIMING_THEMES.forEach((themeName) => {
    [11, 11.25, 11.5, 11.75].forEach((frame) => {
      const input = REFERRAL_INPUTS.fiveReturns;
      const ink = getPaintedInkFromMarkup(draw({ frame, input, themeName }));
      assert.ok(
        ink.every(({ opacity }) => {
          return opacity === 0;
        }),
        `${themeName} f${frame}`,
      );
    });
  });
});

test("the default hold keeps people at the service and one message at home", () => {
  [112, 130, 150].forEach((frame) => {
    const markup = draw({ frame, input: REFERRAL_INPUTS.default });
    assert.deepEqual(getLanesFromMarkup(markup), [
      { id: "r1", personX: SERVICE_X, state: "closed", messageX: DOCK_X },
      {
        id: "r2",
        personX: SERVICE_X,
        state: "attendedOpen",
        messageX: undefined,
      },
      { id: "r3", personX: CLINIC_X, state: "waiting", messageX: undefined },
    ]);
    const ledger = getLedgerFromMarkup(markup);
    assert.equal(ledger.attendance, "2 / 3");
    assert.equal(ledger.returned, "1 / 3");
  });
  const changed = draw({ frame: 150, input: REFERRAL_INPUTS.noReturn });
  assert.equal(getLedgerFromMarkup(changed).attendance, "3 / 3");
  assert.equal(getLedgerFromMarkup(changed).returned, "0 / 3");
  assert.ok(!changed.includes("data-return-id"));
});

test("a message is whole on the frame it leaves and absent before", () => {
  const input = REFERRAL_INPUTS.default;
  const launch = _getContacts(input)[0].launched;
  assert.ok(!draw({ frame: launch - 0.25, input }).includes("data-return-id"));
  const tag = draw({ frame: launch, input }).match(
    /<g[^>]*><rect[^>]*data-return-id[^>]*>/,
  );
  assert.ok(tag, "The message is painted in its own group");
  assert.doesNotMatch(tag[0], /opacity/);
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 40, 66, 65, 12, 101, 85, 111, 80, 47.25, 179, 0, 72];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: REFERRAL_INPUTS.fiveReturns });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
