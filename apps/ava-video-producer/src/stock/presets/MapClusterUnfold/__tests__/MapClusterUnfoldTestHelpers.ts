/** Observable semantic and motion assertions for the authored scene. */
import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MapClusterUnfold } from "../MapClusterUnfold";
import { DEFAULT_INPUT } from "../MapClusterUnfold.fixtures";
import { type Input } from "../MapClusterUnfold.schema";

/** Render available to map cluster unfold tests. */
const render = ({
  frame,
  input = DEFAULT_INPUT,
}: Readonly<{ frame: number; input?: Input }>): string => {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(MapClusterUnfold, {
        frame,
        input,
        accent: "#72d5bd",
        id: "packet28",
      }),
    ),
  );
};

/** Marks available to map cluster unfold tests. */
function _marks({ markup, name }: { markup: string; name: string }): string[] {
  return [
    ...markup.matchAll(new RegExp(`<[^>]*data-${name}="[^"]*"[^>]*>`, "g")),
  ].map((match) => {
    return match[0];
  });
}

/** Attribute available to map cluster unfold tests. */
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

/** Number available to map cluster unfold tests. */
function _number({ markup, name }: { markup: string; name: string }): number {
  return Number(_attribute({ markup, name }));
}

/** Returns visible texts. */
const getVisibleTexts = ({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] => {
  return [
    ...Object.values(input.copy),
    frame >= 104 && frame < 137
      ? "Unfolding"
      : frame >= 78 && frame < 104
        ? input.labels.clusters
        : input.labels.points,
    ...input.points.map((point, index) => {
      return `${index + 1} · ${point.label} → ${input.clusters.findIndex(propEq("id", point.clusterId)) + 1}`;
    }),
    ...input.clusters.map((cluster, index) => {
      return `${index + 1} · ${cluster.label}`;
    }),
    `${input.labels.total}: ${input.points.length}`,
  ];
};
export { render, _marks, _attribute, _number, getVisibleTexts };
