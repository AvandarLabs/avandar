/** Contact timing, column alignment, brace span and total-line layout. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SvgTextEnvelopes } from "../../../../../tests/helpers/SvgPaintAssertions/SvgTextEnvelopes";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { SchoolCostSatchel } from "../SchoolCostSatchel";
import {
  changedInput,
  DEFAULT_INPUT,
  denseInput,
  equalTupleInput,
  minimumInput,
} from "../SchoolCostSatchel.fixtures";
import type { Input } from "../SchoolCostSatchel.schema";

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(SchoolCostSatchel, {
      frame,
      input,
      accent: "#81d7bd",
      id: "packet15-layout",
    }),
  );
}
function _renderAtTempo({
  frame,
  input,
  tempo,
}: Readonly<{ frame: number; input: Input; tempo: number }>): string {
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [{ other: { video: { semantic: { motion: { tempo } } } } }],
  });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: VideoThemeSnapshots.toSource({
        snapshot: theme,
        overrideIds: [],
      }),
      element: "none",
      children: createElement(SchoolCostSatchel, {
        frame,
        input,
        accent: "#81d7bd",
        id: "packet15-tempo",
      }),
    }),
  );
}
function _getLabeledText({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>) {
  return SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).find(
    (entry) => {
      return entry.ariaLabel === label;
    },
  );
}
function _getLandedObjects(markup: string): Array<{ id: string; x: number }> {
  return [
    ...markup.matchAll(
      /data-expense-object="([^"]+)" transform="translate\(([-.\d]+) ([-.\d]+)\)" opacity="([^"]+)"/g,
    ),
  ]
    .filter((match) => {
      return Number(match[4]) > 0 && Math.abs(Number(match[3]) - 270) < 0.01;
    })
    .map((match) => {
      return { id: match[1], x: Number(match[2]) };
    });
}
type BracePaint = {
  command: string;
  x: number;
  y: number;
  pendingX: number | undefined;
  xs: number[];
  ys: number[];
};
function _applyAxisToken({
  state,
  value,
}: Readonly<{ state: BracePaint; value: number }>): BracePaint | undefined {
  if (state.command === "H" || state.command === "h") {
    const x = state.command === "h" ? state.x + value : value;
    return { ...state, x, xs: [...state.xs, x] };
  }
  if (state.command === "V" || state.command === "v") {
    const y = state.command === "v" ? state.y + value : value;
    return { ...state, y, ys: [...state.ys, y] };
  }
  return undefined;
}
function _applyPointToken({
  state,
  value,
}: Readonly<{ state: BracePaint; value: number }>): BracePaint {
  if (state.pendingX === undefined) {
    return { ...state, pendingX: value };
  }
  const relative = state.command === "m" || state.command === "l";
  const x = relative ? state.x + state.pendingX : state.pendingX;
  const y = relative ? state.y + value : value;
  return {
    command: state.command,
    x,
    y,
    pendingX: undefined,
    xs: [...state.xs, x],
    ys: [...state.ys, y],
  };
}
function _applyBraceToken({
  state,
  token,
}: Readonly<{ state: BracePaint; token: string }>): BracePaint {
  if (/^[MmLlHhVv]$/.test(token)) {
    return { ...state, command: token, pendingX: undefined };
  }
  const value = Number(token);
  return (
    _applyAxisToken({ state, value }) ?? _applyPointToken({ state, value })
  );
}
function _getBraceEnds(markup: string): {
  left: number;
  right: number;
  bottom: number;
} {
  const group = markup.match(
    /data-total-bracket="true"[\s\S]*?<path[^>]*\sd="([^"]+)"/,
  );
  assert.ok(group, "The sum brace must be painted");
  const tokens = group[1].match(/[MmLlHhVv]|-?\d*\.?\d+/g) ?? [];
  const painted = tokens.reduce(
    (state, token) => {
      return _applyBraceToken({ state, token });
    },
    {
      command: "M",
      x: 0,
      y: 0,
      pendingX: undefined as number | undefined,
      xs: [] as number[],
      ys: [] as number[],
    },
  );
  return {
    left: Math.min(...painted.xs),
    right: Math.max(...painted.xs),
    bottom: Math.max(...painted.ys),
  };
}

test("the first name and amount stay hidden at f53 and appear at contact f54", () => {
  const before = _render({ frame: 53, input: DEFAULT_INPUT });
  const contact = _render({ frame: 54, input: DEFAULT_INPUT });
  assert.equal(
    _getLabeledText({ markup: before, label: "Workbook" }),
    undefined,
  );
  assert.equal(_getLabeledText({ markup: before, label: "3" }), undefined);
  assert.ok(_getLabeledText({ markup: contact, label: "Workbook" }));
  assert.ok(_getLabeledText({ markup: contact, label: "3" }));
});
test("the second and third amounts stay hidden until contacts f66 and f78", () => {
  const beforeSecond = _render({ frame: 65, input: DEFAULT_INPUT });
  const second = _render({ frame: 66, input: DEFAULT_INPUT });
  const beforeThird = _render({ frame: 77, input: DEFAULT_INPUT });
  const third = _render({ frame: 78, input: DEFAULT_INPUT });
  assert.equal(
    _getLabeledText({ markup: beforeSecond, label: "Transport" }),
    undefined,
  );
  assert.equal(_getLabeledText({ markup: beforeSecond, label: "2" }), undefined);
  assert.ok(_getLabeledText({ markup: second, label: "Transport" }));
  assert.ok(_getLabeledText({ markup: second, label: "2" }));
  assert.equal(
    _getLabeledText({ markup: beforeThird, label: "School clothing" }),
    undefined,
  );
  assert.equal(_getLabeledText({ markup: beforeThird, label: "1" }), undefined);
  assert.ok(_getLabeledText({ markup: third, label: "School clothing" }));
  assert.ok(_getLabeledText({ markup: third, label: "1" }));
});
test("landed object, name and amount centers stay within 2 units from f83", () => {
  const markup = _render({ frame: 83, input: DEFAULT_INPUT });
  const objects = _getLandedObjects(markup);
  assert.equal(objects.length, 3);
  DEFAULT_INPUT.expenses.forEach((expense) => {
    const object = objects.find((entry) => {
      return entry.id === expense.id;
    });
    const name = _getLabeledText({ markup, label: expense.label });
    const amount = _getLabeledText({
      markup,
      label: String(expense.amount),
    });
    assert.ok(object && name && amount);
    const nameCenter = (name.left + name.right) / 2;
    const amountCenter = (amount.left + amount.right) / 2;
    assert.ok(Math.abs(object.x - nameCenter) <= 2);
    assert.ok(Math.abs(object.x - amountCenter) <= 2);
    assert.ok(name.top > 270);
    assert.ok(amount.top - name.bottom < 24);
  });
});
test("brace ends follow the first and last columns and stay inside the cloth", () => {
  [DEFAULT_INPUT, minimumInput, denseInput].forEach((input) => {
    const markup = _render({ frame: 150, input: input });
    const objects = _getLandedObjects(markup);
    const brace = _getBraceEnds(markup);
    const first = objects[0];
    const last = objects[objects.length - 1];
    assert.ok(first && last);
    assert.ok(brace.left <= first.x && brace.right >= last.x);
    assert.ok(Math.abs(brace.left - first.x) <= 40);
    assert.ok(Math.abs(brace.right - last.x) <= 40);
    assert.ok(brace.left >= 325 && brace.right <= 923);
  });
});
test("the listed total reads as one line of label, value and unit under the brace", () => {
  const markup = _render({ frame: 112, input: DEFAULT_INPUT });
  const label = _getLabeledText({ markup, label: "Listed cost" });
  const value = _getLabeledText({ markup, label: "6" });
  const units = SvgTextEnvelopes.getTextElementEnvelopesFromFragment(
    markup,
  ).filter((entry) => {
    return entry.ariaLabel === "example credits";
  });
  const brace = _getBraceEnds(markup);
  assert.ok(label && value);
  assert.equal(units.length, 2);
  const totalUnit = units.find((entry) => {
    return entry.y > brace.bottom;
  });
  assert.ok(totalUnit);
  assert.ok(label.y > brace.bottom);
  assert.ok(Math.abs(label.y - value.y) <= 8);
  assert.ok(Math.abs(value.y - totalUnit.y) <= 8);
  assert.ok(label.left < value.left && value.left < totalUnit.left);
});
test("period and unit share one tight header above the cloth", () => {
  const markup = _render({ frame: 24, input: DEFAULT_INPUT });
  const period = _getLabeledText({ markup, label: "One fictional term" });
  const unit = _getLabeledText({ markup, label: "example credits" });
  assert.ok(period && unit);
  assert.ok(unit.y - period.y > 0 && unit.y - period.y <= 36);
  assert.ok(unit.bottom < 160);
});
test("a slow tempo keeps the first amount hidden through the classic contact frame", () => {
  const markup = _renderAtTempo({
    frame: 54,
    input: DEFAULT_INPUT,
    tempo: 0.8,
  });
  assert.equal(_getLabeledText({ markup, label: "3" }), undefined);
});
test("changed, equal-tuple, two-column and five-column holds keep readable totals", () => {
  const changed = _render({ frame: 112, input: changedInput });
  assert.match(changed, /data-total="8"/);
  assert.ok(_getLabeledText({ markup: changed, label: "Meals this term" }));
  assert.ok(_getLabeledText({ markup: changed, label: "Fare this term" }));
  assert.ok(_getLabeledText({ markup: changed, label: "Donated book" }));
  assert.ok(_getLabeledText({ markup: changed, label: "0" }));
  const equal = _render({ frame: 150, input: equalTupleInput });
  assert.match(equal, /data-total="4"/);
  assert.match(equal, /data-expense-id="first"/);
  assert.match(equal, /data-expense-id="second"/);
  [minimumInput, denseInput].forEach((input) => {
    const markup = _render({ frame: 150, input: input });
    SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup).forEach(
      (text) => {
        assert.ok(text.left >= 0 && text.right <= 960);
      },
    );
  });
});
function _boxesOverlap({
  first,
  second,
}: Readonly<{
  first: { left: number; right: number; top: number; bottom: number };
  second: { left: number; right: number; top: number; bottom: number };
}>): boolean {
  return (
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top
  );
}
function _getColumnTexts({
  markup,
  fontSize,
  labels,
}: Readonly<{
  markup: string;
  fontSize: number;
  labels: ReadonlySet<string>;
}>) {
  return SvgTextEnvelopes.getTextElementEnvelopesFromFragment(markup)
    .filter((entry) => {
      return (
        entry.fontSize === fontSize && labels.has(entry.ariaLabel ?? "")
      );
    })
    .sort((left, right) => {
      return left.x - right.x;
    });
}
test("two-column and five-column name and amount boxes stay disjoint", () => {
  const twoColumnInput = {
    ...DEFAULT_INPUT,
    expenses: DEFAULT_INPUT.expenses.slice(0, 2),
  };
  [twoColumnInput, denseInput].forEach((input) => {
    const markup = _render({ frame: 150, input: input });
    const names = _getColumnTexts({
      markup,
      fontSize: 14,
      labels: new Set(
        input.expenses.map((expense) => {
          return expense.label;
        }),
      ),
    });
    const amounts = _getColumnTexts({
      markup,
      fontSize: 20,
      labels: new Set(
        input.expenses.map((expense) => {
          return String(expense.amount);
        }),
      ),
    });
    assert.equal(names.length, input.expenses.length);
    assert.equal(amounts.length, input.expenses.length);
    names.slice(1).forEach((name, index) => {
      const previousName = names[index];
      const previousAmount = amounts[index];
      const amount = amounts[index + 1];
      assert.ok(previousName && previousAmount && amount);
      assert.equal(_boxesOverlap({ first: previousName, second: name }), false);
      assert.equal(
        _boxesOverlap({ first: previousAmount, second: amount }),
        false,
      );
      assert.equal(
        _boxesOverlap({ first: previousName, second: amount }),
        false,
      );
    });
  });
});
function _getBraceInkBottom(markup: string): number {
  const group = markup.match(
    /data-total-bracket="true"[\s\S]*?<path([^>]*)\sd="([^"]+)"/,
  );
  assert.ok(group, "The sum brace must be painted");
  const strokeWidth = Number(
    group[1].match(/stroke-width="([^"]+)"/)?.[1] ?? "1",
  );
  return _getBraceEnds(markup).bottom + strokeWidth / 2;
}
test("the brace tick clears the painted top of the total value", () => {
  const twoColumnInput = {
    ...DEFAULT_INPUT,
    expenses: DEFAULT_INPUT.expenses.slice(0, 2),
  };
  ([[DEFAULT_INPUT, "6"], [changedInput, "8"], [twoColumnInput, "5"]] as const)
    .forEach(([input, total]) => {
      const markup = _render({ frame: 150, input: input });
      const value = SvgTextEnvelopes.getTextElementEnvelopesFromFragment(
        markup,
      ).find((entry) => {
        return entry.ariaLabel === total && entry.fontSize >= 28;
      });
      assert.ok(value);
      assert.ok(_getBraceInkBottom(markup) < value.top);
    });
});
