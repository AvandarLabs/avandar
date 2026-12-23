import assert from "node:assert/strict";
import { prop, propEq } from "@avandar/utils";
import { SvgPaintAssertions } from "../../../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { SessionPaint } from "./SessionPaint";
import { VaccinationSessionBalanceTestState } from "./VaccinationSessionBalanceTestState";
import type { Input } from "../../VaccinationSessionBalance.schema";
import type { PaintBox, PaintedStroke, PaintedUnit } from "./SessionPaint";

const { render: _render, getColors: _getColors } =
  VaccinationSessionBalanceTestState;

type Session = { name: string; input: Input; themeId?: string };

const MIN_CLEARANCE = 2;
/** The frame on which the opened carrier stands ready. */
const READY_FRAME = 43;
/** The frame on which every accounting region is settled. */
const HOLD_FRAME = 150;
/** Units cross overhead through this frame and only descend after it. */
const LAST_CROSSING_FRAME = 89;
const TRANSIT_FRAMES = Array.from({ length: 65 }, (_, index) => {
  return 44 + index;
});
const BAND: PaintBox = { left: 0, right: 960, top: 43, bottom: 185 };
const USED_PANEL: PaintBox = { left: 280, right: 646, top: 186, bottom: 530 };
/** Height of an Arial digit or capital as a share of its font size. */
const CAPITAL_HEIGHT = 0.72;
/** Lower edge of the used panel's smooth Classic outline. */
const USED_PANEL_EDGE = 530.5;
const LOSS_OPENING_Y = 384;
/** Holds the loss tray's walls and no other container's. */
const LOSS_TRAY: PaintBox = { left: 811, right: 960, top: 372, bottom: 435 };
/** A unit this far inside the loss tray has visibly changed its color. */
const VISIBLE_CONTACT = 1;

function _paint({
  session,
  frame,
}: Readonly<{ session: Session; frame: number }>) {
  const { input, themeId } = session;
  return SessionPaint.fromMarkup(_render({ frame, input, themeId }));
}

/** The first frame on which each unit rests at its settled position. */
function _getLandings(session: Session): Array<PaintedUnit & { at: number }> {
  const settled = _paint({ session, frame: HOLD_FRAME }).units;
  const frames = [...TRANSIT_FRAMES, 109, 110, 111, 112].map((frame) => {
    return { frame, units: _paint({ session, frame }).units };
  });
  return settled.map((unit) => {
    const landing = frames.find(({ units }) => {
      const sample = units.find(propEq("id", unit.id));
      return (
        sample !== undefined &&
        Math.abs(sample.left - unit.left) < 0.01 &&
        Math.abs(sample.top - unit.top) < 0.01
      );
    });
    assert.ok(landing, `${session.name}: ${unit.id} never lands`);
    return { ...unit, at: landing.frame };
  });
}

function _assertUnitsConserved(session: Session): void {
  const expected = session.input.units.map(prop("id")).sort();
  Array.from({ length: 180 }, (_, frame) => {
    return frame;
  }).forEach((frame) => {
    const markup = _render({ frame, input: session.input });
    const drawn = Array.from(markup.matchAll(/ data-dose="([^"]*)"/g)).map(
      ([, id]) => {
        return id;
      },
    );
    assert.deepEqual(drawn.sort(), expected, `${session.name} f${frame}`);
  });
}

function _assertClearance(session: Session): void {
  [READY_FRAME, ...TRANSIT_FRAMES, HOLD_FRAME].forEach((frame) => {
    const { units, strokes, people, labels } = _paint({ session, frame });
    assert.equal(units.length, session.input.units.length);
    units.forEach((unit, index) => {
      const gaps = [
        ...units.slice(index + 1).map((other) => {
          return {
            what: () => {
              return `unit ${other.id}`;
            },
            gap: SessionPaint.getBoxGap(unit, other),
          };
        }),
        ...strokes.map((stroke) => {
          return {
            what: () => {
              return `wall ${JSON.stringify(stroke)}`;
            },
            gap: SessionPaint.getStrokeGap({ box: unit, stroke }),
          };
        }),
        ...[...people, ...labels].map((box) => {
          return {
            what: () => {
              return `ink ${JSON.stringify(box)}`;
            },
            gap: SessionPaint.getBoxGap(unit, box),
          };
        }),
      ];
      const tooClose = gaps.find(({ gap }) => {
        return gap < MIN_CLEARANCE - 1e-6;
      });
      assert.ok(
        tooClose === undefined,
        `${session.name} f${frame}: unit ${unit.id} is ${tooClose?.gap} px from ${tooClose?.what()}`,
      );
    });
  });
}

function _assertUnusedUnitsAvoidUsedPanel(session: Session): void {
  [READY_FRAME, ...TRANSIT_FRAMES, HOLD_FRAME].forEach((frame) => {
    _paint({ session, frame })
      .units.filter(({ outcome }) => {
        return outcome !== "administered";
      })
      .forEach((unit) => {
        assert.ok(
          SessionPaint.getBoxGap(unit, USED_PANEL) >= 0,
          `${session.name} f${frame}: ${unit.outcome} ${unit.id} is inside the used panel`,
        );
      });
  });
}

function _assertBandClear(session: Session): void {
  [READY_FRAME, 66, 108, HOLD_FRAME].forEach((frame) => {
    const { strokes, people, labels } = _paint({ session, frame });
    strokes.forEach((stroke) => {
      assert.ok(
        SessionPaint.getStrokeGap({ box: BAND, stroke }) >= 0,
        `${session.name} f${frame}: furniture in the transport band ${JSON.stringify(stroke)}`,
      );
    });
    [...people, ...labels].forEach((box) => {
      assert.ok(
        SessionPaint.getBoxGap(box, BAND) >= 0,
        `${session.name} f${frame}: ink in the transport band ${JSON.stringify(box)}`,
      );
    });
  });
}

function _assertRecipientsReadable(session: Session): void {
  const landings = _getLandings(session);
  session.input.recipients.forEach(({ id, label }) => {
    const firstLanding = Math.min(
      ...landings.filter(propEq("recipientId", id)).map(prop("at")),
    );
    const { labels } = _paint({ session, frame: firstLanding - 6 });
    const lines = labels.filter(propEq("ariaLabel", label));
    assert.ok(
      lines.length > 0 &&
        lines.every(({ opacity }) => {
          return opacity === 1;
        }),
      `${session.name}: ${label} is not fully readable at f${firstLanding - 6}`,
    );
  });
}

/** The distinct colors of the loss tray's walls. */
function _getLossTrayColors(strokes: readonly PaintedStroke[]): string[] {
  const walls = strokes.filter(({ from, to }) => {
    return [from, to].every(({ x, y }) => {
      return SessionPaint.isPointInBox({ point: { x, y }, box: LOSS_TRAY });
    });
  });
  assert.ok(walls.length > 0, "The loss tray has no walls");
  return [...new Set(walls.map(prop("color")))];
}

/** The loss tray lights up with the first lost unit that enters it. */
function _assertLossBorderFollowsContact(session: Session): void {
  const { line, highlight } = _getColors(session.themeId);
  [READY_FRAME, ...TRANSIT_FRAMES].forEach((frame) => {
    const { units, strokes } = _paint({ session, frame });
    const depth = Math.max(
      ...units.filter(propEq("outcome", "discarded")).map(({ bottom }) => {
        return bottom - LOSS_OPENING_Y;
      }),
    );
    const colors = _getLossTrayColors(strokes);
    if (depth <= 0) {
      assert.deepEqual(colors, [line], `${session.name} f${frame}: lit early`);
    }
    if (depth >= VISIBLE_CONTACT) {
      assert.ok(
        !colors.includes(line),
        `${session.name} f${frame}: the loss tray stays neutral around a lost unit`,
      );
    }
  });
  const hasLoss = session.input.units.some(propEq("outcome", "discarded"));
  assert.deepEqual(
    _getLossTrayColors(_paint({ session, frame: HOLD_FRAME }).strokes),
    [hasLoss ? highlight : line],
    `${session.name}: settled loss tray`,
  );
}

function _assertLossColorFollowsContact(session: Session): void {
  const { highlight } = _getColors(session.themeId);
  [READY_FRAME, ...TRANSIT_FRAMES].forEach((frame) => {
    const { units } = _paint({ session, frame });
    const hasContact = units.some(({ outcome, bottom }) => {
      return outcome === "discarded" && bottom > LOSS_OPENING_Y;
    });
    const markup = _render({
      frame,
      input: session.input,
      themeId: session.themeId,
    });
    assert.ok(
      hasContact || !markup.includes(highlight),
      `${session.name} f${frame}: loss color before the loss opening`,
    );
  });
  _paint({ session, frame: HOLD_FRAME }).units.forEach((unit) => {
    assert.equal(
      unit.fill === highlight,
      unit.outcome === "discarded",
      `${session.name}: settled ${unit.outcome} ${unit.id}`,
    );
  });
}

/** Each leg only ever brings a unit closer to where it is going. */
function _assertUnitsNeverTurnBack(session: Session): void {
  const frames = [READY_FRAME, ...TRANSIT_FRAMES, HOLD_FRAME].map((frame) => {
    return { frame, units: _paint({ session, frame }).units };
  });
  const settled = _paint({ session, frame: HOLD_FRAME }).units;
  frames.slice(1).forEach(({ frame, units }, index) => {
    units.forEach((unit) => {
      const previous = frames[index].units.find(propEq("id", unit.id));
      const terminal = settled.find(propEq("id", unit.id));
      assert.ok(previous && terminal);
      const isDescending = frame > LAST_CROSSING_FRAME;
      const steps = {
        sideways:
          Math.abs(previous.left - terminal.left) -
          Math.abs(unit.left - terminal.left),
        upright: (unit.top - previous.top) * (isDescending ? 1 : -1),
      };
      Object.entries(steps).forEach(([direction, step]) => {
        assert.ok(
          step >= -1e-6,
          `${session.name} f${frame}: ${unit.id} turns back ${-step} px ${direction}`,
        );
      });
    });
  });
}

/** The first frame on which each recipient shows any ink, in order. */
function _getRecipientRevealStarts(session: Session): number[] {
  const starts = TRANSIT_FRAMES.map((frame) => {
    const { labels } = _paint({ session, frame });
    return { frame, names: labels.map(prop("ariaLabel")) };
  });
  return session.input.recipients.map(({ label }) => {
    const start = starts.find(({ names }) => {
      return names.includes(label);
    });
    assert.ok(start, `${session.name}: ${label} is never revealed`);
    return start.frame;
  });
}

/** Text of the totals row: everything not painted before units leave. */
function _getTotalLabels({
  session,
  frame,
}: Readonly<{ session: Session; frame: number }>): string[] {
  const { copy } = session.input;
  return _paint({ session, frame })
    .labels.filter(({ text, ariaLabel }) => {
      return (
        [copy.unit, copy.people].includes(ariaLabel ?? "") ||
        (ariaLabel === undefined && /^\d/.test(text ?? ""))
      );
    })
    .map(({ text }) => {
      return text ?? "";
    });
}

function _assertTotalsFollowLastLanding({
  name,
  input,
}: Readonly<Session>): void {
  // Captions unlike any heading, so only the totals row can match them.
  const copy = { ...input.copy, unit: "unit total", people: "people total" };
  const session = { name, input: { ...input, copy } };
  const lastLanding = Math.max(..._getLandings(session).map(prop("at")));
  Array.from({ length: lastLanding + 1 }, (_, frame) => {
    return frame;
  }).forEach((frame) => {
    assert.deepEqual(
      _getTotalLabels({ session, frame }),
      [],
      `${session.name} f${frame}: total ink before every unit has landed`,
    );
  });
}

function _assertLabelsLegible(session: Session): void {
  const { labels, strokes, people, fills } = _paint({
    session,
    frame: HOLD_FRAME,
  });
  const labelOrder = [...new Set(labels.map(prop("textElementId")))];
  fills.forEach((fill) => {
    labels.forEach((label) => {
      assert.ok(
        labelOrder.indexOf(label.textElementId) >= fill.labelsBeneath ||
          SessionPaint.getBoxGap(label, fill) > 0,
        `${session.name}: ${label.text} is painted over by a container`,
      );
    });
  });
  SvgPaintAssertions.assertPaintClearance({ texts: labels, rectangles: [] });
  labels.forEach((label) => {
    strokes.forEach((stroke) => {
      assert.ok(
        SessionPaint.getStrokeGap({ box: label, stroke }) > 0,
        `${session.name}: ${label.text} is crossed by ${JSON.stringify(stroke)}`,
      );
    });
    people.forEach((person) => {
      assert.ok(
        SessionPaint.getBoxGap(label, person) > 0,
        `${session.name}: ${label.text} touches a person`,
      );
    });
  });
}

/** Settled text keeps apart from other text, the used panel and the edge. */
function _assertTextApart(session: Session) {
  const { labels } = _paint({ session, frame: HOLD_FRAME });
  SvgPaintAssertions.assertPaintClearance({ texts: labels, rectangles: [] });
  labels.forEach(({ text, left, right, bottom, baselineY, fontSize }) => {
    assert.ok(baselineY !== undefined && fontSize !== undefined);
    assert.ok(
      left >= 0 && right <= 960 && bottom <= 600,
      `${session.name}: ${text} leaves the canvas at y ${bottom}`,
    );
    assert.ok(
      baselineY < USED_PANEL.bottom ||
        baselineY - CAPITAL_HEIGHT * fontSize > USED_PANEL_EDGE,
      `${session.name}: ${text} reaches up into the used panel`,
    );
  });
  return labels;
}

/**
 * Checks what a rendered session paints, read back from its SVG, so the
 * route and reveal order are judged without trusting the layout's numbers.
 */
export const SessionRouteAssertions = {
  /** Each authored unit has one element on each of the 180 frames. */
  assertUnitsConserved: _assertUnitsConserved,
  /** Units keep two pixels from each other, closed walls and all ink. */
  assertClearance: _assertClearance,
  /** Remaining and lost units never enter the used panel. */
  assertUnusedUnitsAvoidUsedPanel: _assertUnusedUnitsAvoidUsedPanel,
  /** Nothing but units is painted in the overhead transport band. */
  assertBandClear: _assertBandClear,
  /** Each recipient's name is opaque six frames before their first unit. */
  assertRecipientsReadable: _assertRecipientsReadable,
  /** The loss color waits for a lost unit to reach the loss tray. */
  assertLossColorFollowsContact: _assertLossColorFollowsContact,
  /** The loss tray's walls light up with the first unit that enters. */
  assertLossBorderFollowsContact: _assertLossBorderFollowsContact,
  /** Units rise, cross and descend without ever reversing. */
  assertUnitsNeverTurnBack: _assertUnitsNeverTurnBack,
  /** The first frame on which each recipient shows any ink. */
  getRecipientRevealStarts: _getRecipientRevealStarts,
  /** No total is painted until every unit has landed. */
  assertTotalsFollowLastLanding: _assertTotalsFollowLastLanding,
  /** Settled labels are uncovered and clear of all lines and people. */
  assertLabelsLegible: _assertLabelsLegible,
  /** Returns the settled text after checking for overprint and clipping. */
  assertTextApart: _assertTextApart,
  /** The painted text of the totals row on one frame. */
  getTotalLabels: _getTotalLabels,
};
