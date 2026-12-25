import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CONSENT_INPUTS,
  CONSENT_NAMES,
  consentStage,
  drawConsent,
  getMarkedBox,
  getMarkedInk,
  getSpan,
  getWordsOnCard,
  type Shot,
} from "./consentStage";
import type { Input } from "../ReferralConsentWithdrawal.schema";

const { getTheme, timingThemes } = consentStage;

/** The contacts that hang on a withdrawn permission. */
function _getStoppedContacts(input: Input): Input["plannedContacts"] {
  return input.plannedContacts.filter(({ permissionId }) => {
    return input.permissions.some(({ id, withdrawn }) => {
      return withdrawn && id === permissionId;
    });
  });
}

/** Whether something is drawn in the color of a withdrawn permission. */
function _isAmber({
  name,
  value,
  ...shot
}: Shot & Readonly<{ name: string; value: string }>): boolean {
  const { highlight } = getTheme(shot.themeName ?? "classic").semantic.color;
  return getMarkedInk({ ...shot, name, value }).some(({ color }) => {
    return color === highlight;
  });
}

test("nothing is amber, turned or set aside before the first slip turns", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [12, 30, 35, 35.75, 36].forEach((frame) => {
        const { highlight } = getTheme(themeName).semantic.color;
        const amber = ["data-contact", "data-link", "data-slip", "data-tray"]
          .flatMap((mark) => {
            return getMarkedInk({ frame, input, themeName, name: mark });
          })
          .filter(({ color }) => {
            return color === highlight;
          });
        assert.deepEqual(amber, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("the turned slip, its link and its contact are amber at f41, and the visit is not", () => {
  const shot = { frame: 41 };
  assert.ok(_isAmber({ ...shot, name: "data-slip", value: "housing" }));
  assert.ok(_isAmber({ ...shot, name: "data-link", value: "housing" }));
  assert.ok(_isAmber({ ...shot, name: "data-contact", value: "call1" }));
  assert.ok(!_isAmber({ ...shot, name: "data-slip", value: "learning" }));
  assert.ok(!_isAmber({ ...shot, name: "data-link", value: "learning" }));
  assert.ok(!_isAmber({ ...shot, name: "data-contact", value: "call2" }));
  assert.ok(
    getWordsOnCard({ ...shot, contactId: "call2" }).includes("Still permitted"),
  );
  assert.ok(
    getWordsOnCard({ ...shot, contactId: "call1" }).includes(
      "Permission withdrawn",
    ),
  );
});

/** The contacts at which a permission's link ends, and whether it has one. */
function _getLinkEnds(shot: Shot & Readonly<{ id: string }>) {
  const { id, ...rest } = shot;
  const link = getMarkedInk({ ...rest, name: "data-link", value: id });
  const slip = getMarkedBox({ ...rest, name: "data-slip", value: id })!;
  return {
    hasStart: link.some(({ left }) => {
      return Math.abs(left - slip.right) < 6;
    }),
    contactIds: (shot.input ?? CONSENT_INPUTS.default).plannedContacts
      .map((contact) => {
        return contact.id;
      })
      .filter((contactId) => {
        const card = getMarkedBox({
          ...rest,
          name: "data-contact-card",
          value: contactId,
        })!;
        return link.some(({ right, top, bottom }) => {
          return (
            Math.abs(right - card.left) < 3 &&
            top > card.top &&
            bottom < card.bottom
          );
        });
      }),
  };
}

test("every permission has one link that ends at each of its own contacts", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    [30, 68, 84, 150].forEach((frame) => {
      input.permissions.forEach(({ id }) => {
        const own = input.plannedContacts
          .filter(({ permissionId }) => {
            return permissionId === id;
          })
          .map((contact) => {
            return contact.id;
          });
        assert.deepEqual(
          _getLinkEnds({ frame, input, id }),
          { hasStart: own.length > 0, contactIds: own },
          `${name} f${frame} ${id}`,
        );
      });
    });
  });
});

/** Holds one stopped contact to its whole way into its hold place. */
function _assertSlide({
  contactId,
  permissionId,
  place,
  where,
  ...stage
}: Omit<Shot, "frame"> &
  Readonly<{
    contactId: string;
    permissionId: string;
    place: number;
    where: string;
  }>): void {
  const getBox = (frame: number) => {
    return getMarkedBox({
      ...stage,
      frame,
      name: "data-contact-card",
      value: contactId,
    })!;
  };
  const { themeName } = stage;
  const span = getSpan({ first: 60, gap: 16, duration: 16, place, themeName });
  const ready = getBox(30);
  const held = getBox(150);
  assert.ok(held.left - ready.left >= 60, `${where} moves aside`);
  assert.ok(
    drawConsent({ ...stage, frame: 60 }).includes(
      `data-permission="${permissionId}" data-withdrawn="true"`,
    ),
    `${where} slip`,
  );
  const boxes = getQuarterFrames({ from: 56, to: 112 }).map((frame) => {
    return { frame, box: getBox(frame) };
  });
  boxes.slice(1).forEach(({ frame, box }, index) => {
    const at = `${where} f${frame}`;
    assert.ok(box.left >= boxes[index].box.left - 1e-6, `${at} runs back`);
    assert.ok(Math.abs(box.top - ready.top) < 1.6, `${at} rises`);
    assert.ok(frame > span.from || box.left < ready.left + 1.6, `${at} early`);
  });
  assert.ok(span.to <= 108.001, where);
  assert.ok(Math.abs(getBox(span.to + 0.001).left - held.left) < 1.6, where);
}

test("a stopped contact slides level into its hold place after its own slip has turned", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    const themes = name === "threeStopped" ? timingThemes : ["classic"];
    themes.forEach((themeName) => {
      _getStoppedContacts(input).forEach(({ id, permissionId }, place) => {
        _assertSlide({
          input,
          themeName,
          contactId: id,
          permissionId,
          place,
          where: `${name} ${themeName} ${id}`,
        });
      });
    });
  });
});

test("a card is held on the frame it lands and not a quarter frame before", () => {
  const input = CONSENT_INPUTS.threeStopped;
  timingThemes.forEach((themeName) => {
    input.plannedContacts.forEach(({ id }, place) => {
      const { to: lands } = getSpan({
        first: 60,
        gap: 16,
        duration: 16,
        place,
        themeName,
      });
      const getState = (frame: number): string => {
        return drawConsent({ frame, input, themeName })
          .split(`data-contact="${id}" data-state="`)[1]
          .split('"')[0];
      };
      const where = `${themeName} ${id}`;
      assert.equal(getState(lands - 0.25), "prepared", where);
      assert.equal(getState(lands + 0.001), "held", where);
      assert.ok(lands <= 108.001, where);
    });
  });
});

test("only the stopped contacts are held at f118, each with the team it may not reach", () => {
  const getCard = (
    card: Readonly<{ contactId: string; input: Input }>,
  ): string[] => {
    return getWordsOnCard({ ...card, frame: 118 });
  };
  const { shared, threeStopped, purposeOnly, changed } = CONSENT_INPUTS;
  assert.deepEqual(getCard({ contactId: "visit", input: shared }), [
    "Prepared visit request",
    "Still permitted",
  ]);
  ["call", "letter"].forEach((id) => {
    assert.deepEqual(getCard({ contactId: id, input: shared }).slice(1), [
      "Do not contact",
      "Demo housing team",
    ]);
  });
  assert.deepEqual(
    getCard({ contactId: "check", input: threeStopped }).slice(1),
    ["Do not contact", "Demo health team"],
  );
  assert.deepEqual(
    getCard({ contactId: "call1", input: purposeOnly }).slice(1),
    ["Do not contact", "Discuss a referral"],
  );
  assert.deepEqual(getCard({ contactId: "", input: changed }), [
    "Do not contact",
  ]);
});

test("the held words are fully readable from f118 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    const settled = drawConsent({ frame: 118, themeName });
    [125, 140, 149.5].forEach((frame) => {
      assert.equal(drawConsent({ frame, themeName }), settled, themeName);
    });
    getMarkedInk({ frame: 118, themeName, name: "data-contact" }).forEach(
      ({ opacity }) => {
        assert.ok(opacity >= 0.9, themeName);
      },
    );
    assert.doesNotMatch(
      settled.split("data-contact=")[1],
      /opacity="0\.[0-8]/,
      themeName,
    );
  });
});

test("the same key stands at a slip and at every contact that hangs on it", () => {
  CONSENT_NAMES.forEach((name) => {
    const input = CONSENT_INPUTS[name];
    [30, 150].forEach((frame) => {
      const markup = drawConsent({ frame, input });
      const keys = [
        ...markup.matchAll(/data-key="([^"]*)" data-shape="(\w+)"/g),
      ];
      input.permissions.forEach(({ id }) => {
        const own = keys.filter(([, permissionId]) => {
          return permissionId === id;
        });
        const contacts = input.plannedContacts.filter(({ permissionId }) => {
          return permissionId === id;
        });
        const numEnds = contacts.length > 0 ? 1 + contacts.length : 0;
        assert.equal(own.length, numEnds, `${name} ${id}`);
        const shapes = new Set(
          own.map(([, , shape]) => {
            return shape;
          }),
        );
        assert.equal(shapes.size, Math.min(1, numEnds), `${name} ${id}`);
      });
    });
  });
});

/** Holds the participant's hand to the slip's edge while one slip turns. */
function _assertHandOnSlip({
  id,
  place,
  ...stage
}: Omit<Shot, "frame"> & Readonly<{ id: string; place: number }>): void {
  const { themeName } = stage;
  const { from, to } = getSpan({
    first: 36,
    gap: 8,
    duration: 6,
    place,
    themeName,
  });
  const frames = getQuarterFrames({ from: 0.25, to: 8 }).map((step) => {
    return from + step;
  });
  frames.forEach((frame) => {
    if (frame >= to) {
      return;
    }
    const [hand] = [
      ...drawConsent({ ...stage, frame }).matchAll(
        /data-participant-hand="turn"[^>]*data-hand-x="([\d.]+)" data-hand-y="([\d.]+)"/g,
      ),
    ].map(([, x, y]) => {
      return { x: Number(x), y: Number(y) };
    });
    const slip = getMarkedBox({
      ...stage,
      frame,
      name: "data-slip",
      value: id,
    })!;
    const where = `${themeName} ${id} f${frame}`;
    // The slip's box reaches out by half its line and its wobble.
    const reach = 4;
    assert.ok(hand, where);
    assert.ok(Math.abs(hand.x - slip.left) < reach, where);
    const [above, below] = [slip.top, slip.bottom].map((edge) => {
      return Math.abs(hand.y - edge);
    });
    assert.ok(Math.min(above, below) < reach, where);
  });
}

test("the hand stays on the edge of the slip it turns, one after the other", () => {
  const input = CONSENT_INPUTS.threeStopped;
  timingThemes.forEach((themeName) => {
    input.permissions.forEach(({ id }, place) => {
      _assertHandOnSlip({ input, themeName, id, place });
    });
  });
});

test("the earlier record never changes", () => {
  const input = CONSENT_INPUTS.dense;
  const getHistory = (frame: number): string => {
    return drawConsent({ frame, input }).split('data-history="retained"')[1];
  };
  [36, 41, 68, 100, 150].forEach((frame) => {
    assert.equal(getHistory(frame), getHistory(12));
  });
});

test("no telephone stands on the way of the cards", () => {
  assert.doesNotMatch(drawConsent({ frame: 68 }), /data-phone/);
});
