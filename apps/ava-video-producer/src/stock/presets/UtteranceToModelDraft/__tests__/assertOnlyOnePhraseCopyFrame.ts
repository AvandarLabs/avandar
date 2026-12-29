import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { getDraftItems } from "../getDraftItems";
import { _attributes, _render } from "./UtteranceToModelDraftTestHelpers";
import type { fixtures } from "../UtteranceToModelDraft.fixtures";

/** The model item a tag is marked with. */
function _getMarkedItem({
  tag,
  marker,
}: Readonly<{ tag: string; marker: string }>): string | undefined {
  return tag.match(new RegExp(`data-${marker}="([^"]*)"`))?.[1];
}

/**
 * Asserts that at most one phrase copy travels, that the card of its item is
 * not there yet, and that the cards come in the order of the items.
 */
export function assertOnlyOnePhraseCopyFrame({
  frame,
  input,
}: Readonly<{
  frame: number[][number];
  input: (typeof fixtures)[number]["input"];
}>): void {
  const markup = _render({ frame: frame, input: input });
  const copies = _attributes({ markup, marker: "phrase-copy" });
  const cards = _attributes({ markup, marker: "model-item" }).map((tag) => {
    return _getMarkedItem({ tag, marker: "model-item" });
  });
  const active = copies.filter((copy) => {
    return (
      SvgAttributes.getNumberFromMarkup({ attributes: copy, name: "opacity" }) >
      0
    );
  });
  assert.ok(active.length <= 1, `frame ${frame}: overlapping phrase copies`);
  const ids = getDraftItems(input).map(prop("id"));
  assert.deepEqual(cards, ids.slice(0, cards.length), `frame ${frame}`);
  active.forEach((tag) => {
    const id = _getMarkedItem({ tag, marker: "phrase-copy" });
    assert.equal(id, ids[cards.length], `frame ${frame}`);
  });
  if (frame === 130) {
    assert.equal(active.length, 0);
    assert.equal(cards.length, ids.length);
  }
}
