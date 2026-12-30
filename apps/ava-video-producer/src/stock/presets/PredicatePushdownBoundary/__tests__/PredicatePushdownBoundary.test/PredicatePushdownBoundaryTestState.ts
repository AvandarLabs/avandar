import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PredicatePushdownBoundary } from "../../PredicatePushdownBoundary";
import { DEFAULT_INPUT } from "../../PredicatePushdownBoundary.fixtures";
import { type Input } from "../../PredicatePushdownBoundary.schema";

const render = ({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string => {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(PredicatePushdownBoundary, {
        frame,
        input,
        accent: "#72d5bd",
        id: "packet28",
      }),
    ),
  );
};

function _marks({ markup, name }: { markup: string; name: string }): string[] {
  return [
    ...markup.matchAll(new RegExp(`<[^>]*data-${name}="[^"]*"[^>]*>`, "g")),
  ].map((match) => {
    return match[0];
  });
}

function _attribute({
  markup,
  name,
}: {
  markup: string;
  name: string;
}): string {
  const result = markup.match(new RegExp(` ${name}="([^"]*)"`));
  assert.ok(result, `Missing ${name} in ${markup}`);
  return result[1];
}

function _number({ markup, name }: { markup: string; name: string }): number {
  return Number(_attribute({ markup, name }));
}

const getVisibleTexts = ({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] => {
  return [
    ...Object.values(input.copy),
    input.labels.source,
    input.labels.destination,
    ...(frame >= 65 ? [input.labels.condition] : []),
    ...(frame >= 87 ? [input.labels.retained] : []),
    ...(frame >= 106 ? [input.labels.transferred] : []),
    input.metric.label,
    `${input.predicate.operator} ${input.predicate.threshold} ${input.metric.unit}`,
  ];
};

function _accounting(markup: string): Array<{ kind: string; content: string }> {
  // Each part starts with the kind and holds what is painted up to the next.
  return markup
    .split('<g data-accounting="')
    .slice(1)
    .map((part) => {
      const [kind] = part.split('"');
      return { kind, content: part };
    });
}
/** Shared authored fixtures and renderers for this preset's assertions. */
export const PredicatePushdownBoundaryTestState = {
  /** Render used by the predicate pushdown boundary test assertions. */
  render,
  /** Marks used by the predicate pushdown boundary test assertions. */
  marks: _marks,
  /** Attribute used by the predicate pushdown boundary test assertions. */
  attribute: _attribute,
  /** Number used by the predicate pushdown boundary test assertions. */
  number: _number,
  /** Returns visible texts. */
  getVisibleTexts,
  /** Accounting used by the predicate pushdown boundary test assertions. */
  accounting: _accounting,
};
