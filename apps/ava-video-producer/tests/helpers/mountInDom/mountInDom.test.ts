import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useEffect, useRef, useState } from "react";
import { mountInDom } from "./mountInDom";

/** Draws the first frame it was ever given, whatever frame it gets later. */
function StaleFrame({ frame }: { frame: number }) {
  const first = useRef(frame);
  return createElement("text", {}, first.current);
}

/** Draws its frame a moment late, through an effect. */
function LateFrame({ frame }: { frame: number }) {
  const [drawn, setDrawn] = useState(-1);
  useEffect(
    function drawFrame() {
      setDrawn(frame);
    },
    [frame],
  );
  return createElement("text", {}, drawn);
}

test("a graphic that holds on to an earlier frame differs from a fresh one", async (context) => {
  const tree = mountInDom(context);
  await tree.draw(createElement(StaleFrame, { frame: 1 }));
  const element = createElement(StaleFrame, { frame: 2 });
  assert.equal(await tree.draw(element), "<text>1</text>");
  assert.equal(await tree.drawFresh(element), "<text>2</text>");
});

test("markup is read after effects have drawn the state they set", async (context) => {
  const tree = mountInDom(context);
  const draw = (frame: number) => {
    return tree.draw(createElement(LateFrame, { frame }));
  };
  assert.equal(await draw(1), "<text>1</text>");
  assert.equal(await draw(2), "<text>2</text>");
});
