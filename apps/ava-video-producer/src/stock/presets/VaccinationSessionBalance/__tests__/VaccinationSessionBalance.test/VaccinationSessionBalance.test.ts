import { VaccinationSessionBalanceTestState } from "./VaccinationSessionBalanceTestState";

const {
  render: _render,
  makeElement: _makeElement,
  textLayoutOptions,
  getRecipientLabelBounds: _getRecipientLabelBounds,
} = VaccinationSessionBalanceTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { vaccinationSessionBalanceContract } from "../../VaccinationSessionBalance.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../VaccinationSessionBalance.fixtures";
import {
  inputSchema,
  type Input,
} from "../../VaccinationSessionBalance.schema";
import { assertTokensLeaveCarrierOnceFrame as _assertTokensLeaveCarrierOnceFrame } from "./assertTokensLeaveCarrierOnceFrame";
import { getTotalFontSizes } from "./getTotalFontSizes";
import { mountSessionInDom } from "./mountSessionInDom";
import { SessionRouteAssertions } from "./SessionRouteAssertions";
import { sessionRouteInputs } from "./sessionRouteInputs";

test("default vaccination hold frame retains authored dose and recipient counts", () => {
  const markup = _render({ frame: 150 });
  assert.equal(
    (markup.match(/data-dose=/g) ?? []).length,
    DEFAULT_INPUT.units.length,
  );
  assert.equal(
    (markup.match(/data-recipient=/g) ?? []).length,
    DEFAULT_INPUT.recipients.length,
  );
});

registerStockPresetAssertions({
  ...textLayoutOptions,
  defaultInput: DEFAULT_INPUT,
  invalidInputs,
  contract: vaccinationSessionBalanceContract,
});

registerStockTextLayoutAssertions(textLayoutOptions);

test("tokens leave the carrier once, remain conserved and settle beside the exact recipient", () => {
  const input = fixtures[2].input;
  [24, 36, 58, 80, 108, 150].forEach((frame) => {
    return _assertTokensLeaveCarrierOnceFrame({ frame, input });
  });
  const onePerson: Input = {
    ...input,
    recipients: [input.recipients[0]],
    units: input.units.map((unit) => {
      return { ...unit, recipientId: input.recipients[0].id };
    }),
  };
  assert.equal(inputSchema.safeParse(onePerson).success, true);
  const markup = _render({ frame: 150, input: onePerson });
  assert.equal((markup.match(/data-recipient=/g) ?? []).length, 1);
  assert.match(markup, /data-people-total="1"/);
  assert.match(markup, /data-equation="12\+0\+0"/);
  assert.doesNotMatch(
    _render({ frame: 150, input: fixtures[1].input }),
    /data-recipient=/,
  );
});

test("every final destination owns precisely its authored unit identities", () => {
  const markup = _render({ frame: 150 });
  DEFAULT_INPUT.units.forEach((unit) => {
    const token = Array.from(
      markup.matchAll(/<rect data-dose="([^"]*)"[^>]*>/g),
    ).find((match) => {
      return match[1] === unit.id;
    })?.[0];
    assert.ok(token);
    assert.ok(token.includes(`data-outcome="${unit.outcome}"`));
    if (unit.recipientId !== null) {
      assert.ok(token.includes(`data-recipient-id="${unit.recipientId}"`));
    } else {
      assert.ok(!token.includes("data-recipient-id="));
    }
  });
});

test("concentrated doses stay clear of complete recipient labels and neighboring rows", () => {
  [1, 6].forEach((numRecipients) => {
    const recipients = fixtures[2].input.recipients.slice(0, numRecipients);
    const input = inputSchema.parse({
      ...fixtures[2].input,
      recipients,
      units: Array.from({ length: 12 }, (_, index) => {
        return {
          id: `dose${index}`,
          outcome: "administered",
          recipientId:
            recipients[
              index < 13 - numRecipients ? 0 : index - (12 - numRecipients)
            ].id,
        };
      }),
    });
    [108, 150, 167].forEach((frame) => {
      const markup = _render({ frame, input });
      const labels = _getRecipientLabelBounds(markup);
      assert.equal(labels.length, numRecipients * 3);
      const tokens = Array.from(
        markup.matchAll(
          /<rect data-dose="[^"]*"[^>]* x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/g,
        ),
      );
      assert.equal(tokens.length, 12);
      tokens.forEach(([, x, y, width, height]) => {
        return labels.forEach((label) => {
          assert.ok(
            Number(x) + Number(width) <= label.left ||
              Number(x) >= label.right ||
              Number(y) + Number(height) <= label.top ||
              Number(y) >= label.bottom,
            `dose [${x}, ${y}, ${width}, ${height}] intersects label ${JSON.stringify(label)}`,
          );
        });
      });
    });
  });
});

const SESSIONS = Object.entries(sessionRouteInputs).map(([name, input]) => {
  return { name, input };
});

test("every authored unit is drawn exactly once on every frame", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertUnitsConserved);
});

test("painted units keep two pixels from each other, closed walls and labels", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertClearance);
});

test("painted units keep their clearance under the studio themes", () => {
  ["figtree-studio", "inter-studio"].forEach((themeId) => {
    SESSIONS.filter(({ name }) => {
      return ["default", "one-recipient-12", "mixed-12"].includes(name);
    }).forEach((session) => {
      SessionRouteAssertions.assertClearance({ ...session, themeId });
    });
  });
});

test("a slow, heavy, overshooting theme keeps the clearance and reveal order", () => {
  const themeId = "slow-heavy-overshoot";
  SESSIONS.filter(({ name }) => {
    return ["default", "six-recipients-12", "mixed-12"].includes(name);
  }).forEach((session) => {
    const themed = { ...session, themeId };
    SessionRouteAssertions.assertClearance(themed);
    SessionRouteAssertions.assertBandClear(themed);
    SessionRouteAssertions.assertRecipientsReadable(themed);
    SessionRouteAssertions.assertLossColorFollowsContact(themed);
  });
});

test("hand-drawn walls keep the clearance and leave every label legible", () => {
  ["rough-lines", "wildest-lines"].forEach((themeId) => {
    SESSIONS.forEach((session) => {
      const themed = {
        ...session,
        name: `${themeId} ${session.name}`,
        themeId,
      };
      SessionRouteAssertions.assertClearance(themed);
      SessionRouteAssertions.assertBandClear(themed);
      SessionRouteAssertions.assertLabelsLegible(themed);
    });
  });
});

test("hand-drawn walls are the same in every process, whatever the seed", (context) => {
  // One process keeps each path it has drawn, so a second drawing cannot
  // show a difference. Reading a random number can.
  const random = context.mock.method(Math, "random");
  ["seed-zero-lines", "seed-half-lines"].forEach((themeId) => {
    ["mixed-12", "all-remaining-12"].forEach((name) => {
      const input = sessionRouteInputs[name];
      SessionRouteAssertions.assertClearance({
        name: `${themeId} ${name}`,
        input,
        themeId,
      });
    });
    assert.equal(random.mock.callCount(), 0, themeId);
  });
});

test("units never turn back under a travel curve that does", () => {
  SESSIONS.forEach((session) => {
    const themed = { ...session, themeId: "reversing-travel" };
    SessionRouteAssertions.assertUnitsNeverTurnBack(themed);
    SessionRouteAssertions.assertClearance(themed);
  });
});

test("recipients follow the theme's list stagger and are still ready in time", () => {
  const session = {
    name: "six-recipients-12",
    input: sessionRouteInputs["six-recipients-12"],
  };
  const getSpread = (themeId: string) => {
    const themed = { ...session, themeId };
    SessionRouteAssertions.assertRecipientsReadable(themed);
    const starts = SessionRouteAssertions.getRecipientRevealStarts(themed);
    return Math.max(...starts) - Math.min(...starts);
  };
  assert.equal(getSpread("together-stagger"), 0);
  assert.equal(getSpread("classic"), 10);
  assert.ok(getSpread("wide-stagger") > 10);
});

test("totals keep every size of the type scale that fits", () => {
  SESSIONS.filter(({ name }) => {
    return name !== "dense";
  }).forEach((session) => {
    const { showEquation, showPeopleTotal } = session.input;
    const totals = [showEquation, showPeopleTotal].filter(Boolean);
    [8, 36, 40, 45].forEach((size) => {
      assert.deepEqual(
        getTotalFontSizes({ input: session.input, themeId: `figures-${size}` }),
        totals.map(() => {
          return size;
        }),
        `${session.name} at ${size} px`,
      );
    });
  });
});

test("totals keep a size whose digits clear the panel in their own font", () => {
  assert.deepEqual(
    getTotalFontSizes({ input: DEFAULT_INPUT, themeId: "courier-figures-50" }),
    [50, 50],
  );
  // This equation is too tall for the panel, but ends before it.
  assert.deepEqual(
    getTotalFontSizes({
      input: sessionRouteInputs["lost-first"],
      themeId: "figtree-figures-46",
    }),
    [46, 46],
  );
});

test("totals and captions stay apart at every size of the type scale", () => {
  const widest = sessionRouteInputs["one-recipient-12"];
  // The widest equation leaves its caption the least room.
  const longest = ["dose units out of the cold box today", "界".repeat(42)].map(
    (caption) => {
      return {
        name: `caption ${caption}`,
        input: inputSchema.parse({
          ...widest,
          copy: { ...widest.copy, unit: caption, people: caption },
        }),
      };
    },
  );
  [8, 36, 40, 45, 96, 160].forEach((size) => {
    [...SESSIONS, ...longest].forEach((session) => {
      SessionRouteAssertions.assertTextApart({
        name: `${session.name} at ${size} px`,
        input: session.input,
        themeId: `figures-${size}`,
      });
    });
  });
});

test("no remaining or lost unit enters the used panel", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertUnusedUnitsAvoidUsedPanel);
});

test("the transport band holds only units once the carrier is open", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertBandClear);
});

test("every recipient name is readable six frames before their first unit lands", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertRecipientsReadable);
});

test("loss color waits for a lost unit to reach the loss tray", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertLossColorFollowsContact);
});

test("the loss tray lights up with the first lost unit inside it", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertLossBorderFollowsContact);
});

test("opening units share one color before any outcome is known", () => {
  SESSIONS.forEach(({ name, input }) => {
    const fills = Array.from(
      _render({ frame: 43, input }).matchAll(
        /<rect data-dose=[^>]* fill="([^"]*)"/g,
      ),
    ).map(([, fill]) => {
      return fill;
    });
    assert.equal(new Set(fills).size, 1, `${name}: ${fills.join()}`);
  });
});

test("no total is painted until every unit has landed", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertTotalsFollowLastLanding);
});

test("the default equation is painted from frame 109 through the hold", () => {
  Array.from({ length: 59 }, (_, index) => {
    return 109 + index;
  }).forEach((frame) => {
    assert.deepEqual(
      SessionRouteAssertions.getTotalLabels({
        session: { name: "default", input: DEFAULT_INPUT },
        frame,
      }).sort(),
      ["3", "6 = 3 + 2 + 1", "People served", "dose units"],
      `f${frame}`,
    );
  });
});

test("two units for one person settle as three used units and two people", () => {
  assert.deepEqual(
    SessionRouteAssertions.getTotalLabels({
      session: { name: "changed", input: fixtures[3].input },
      frame: 150,
    }).sort(),
    ["2", "6 = 3 + 2 + 1", "People served", "dose units"],
  );
});

test("each total toggle hides only its own total", () => {
  const getLabels = (toggles: Partial<Input>) => {
    return SessionRouteAssertions.getTotalLabels({
      session: { name: "toggles", input: { ...DEFAULT_INPUT, ...toggles } },
      frame: 150,
    }).sort();
  };
  assert.deepEqual(getLabels({ showEquation: false }), ["3", "People served"]);
  assert.deepEqual(getLabels({ showPeopleTotal: false }), [
    "6 = 3 + 2 + 1",
    "dose units",
  ]);
  assert.deepEqual(
    getLabels({ showEquation: false, showPeopleTotal: false }),
    [],
  );
});

test("settled labels are never covered, crossed or overprinted", () => {
  SESSIONS.forEach(SessionRouteAssertions.assertLabelsLegible);
  ["figtree-studio", "inter-studio"].forEach((themeId) => {
    // The studio fonts have no glyphs for the dense fixture's characters.
    SESSIONS.filter(({ name }) => {
      return name !== "dense";
    }).forEach((session) => {
      SessionRouteAssertions.assertLabelsLegible({ ...session, themeId });
    });
  });
});

test("seeking one mounted session to any frame matches a fresh mount", async (context) => {
  const frames = [150, 44, 108, 0, 66, 43, 91, 179, 104, 88, 12, 109, 28];
  const seek = [...frames, ...[...frames].reverse()];
  const mounted = mountSessionInDom(context);
  await SESSIONS.reduce(async (previousSession, { name, input }) => {
    await previousSession;
    await seek.reduce(async (previousFrame, frame) => {
      await previousFrame;
      const element = _makeElement({ frame, input });
      assert.equal(
        await mounted.draw(element),
        await mounted.drawFresh(element),
        `${name} f${frame}`,
      );
    }, Promise.resolve());
  }, Promise.resolve());
});
