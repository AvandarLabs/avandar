import assert from "node:assert/strict";
import test from "node:test";
import { noop } from "@avandar/utils";
import { JSDOM } from "jsdom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { continuityAppearanceSchema } from "../continuity/continuityAppearance/continuityAppearance";
import { useFilmControl, type AppliedThemeRequest } from "./useFilmControl";

test("parent theme and appearance messages follow the film's capabilities", async (t) => {
  const { window } = new JSDOM("<div id='root'></div>", {
    url: "https://gallery.example/live.html",
  });
  const parent = { postMessage: t.mock.fn() };
  Object.defineProperty(window, "parent", { value: parent });
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    location: globalThis.location,
  };
  Object.assign(globalThis, {
    window,
    document: window.document,
    location: window.location,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const root = createRoot(window.document.getElementById("root")!);
  const onAppearance = t.mock.fn();
  const applied: AppliedThemeRequest[] = [];
  function Player({
    id,
    isContinuity,
  }: Readonly<{ id: string; isContinuity: boolean }>) {
    useFilmControl({
      id,
      isContinuity,
      player: { current: null },
      appearance: continuityAppearanceSchema.parse({}),
      captions: true,
      speed: 1,
      loop: false,
      previewFrames: 100,
      usedTokens: [],
      onAppearance,
      onTheme: (request) => {
        applied.push(request);
      },
      onLoop: noop,
      onSpeed: noop,
    });
    return null;
  }
  try {
    for (const [id, isContinuity, acceptsTheme] of [
      ["brand-lockup", false, true],
      ["shared-object-handoff", true, true],
      ["avandar-home", false, false],
    ] as const) {
      await act(async () => {
        root.render(<Player id={id} isContinuity={isContinuity} />);
      });
      applied.length = 0;
      onAppearance.mock.resetCalls();
      parent.postMessage.mock.resetCalls();
      const messages = [
        ["appearance", { cameraMotion: false }],
        ["theme", { themeId: "avandar-night", documents: [], patches: [] }],
      ];
      messages.forEach(([action, value]) => {
        window.dispatchEvent(
          new window.MessageEvent("message", {
            source: window.parent,
            origin: window.location.origin,
            data: {
              type: "film-control",
              id,
              action,
              value,
              requestKey: "current",
            },
          }),
        );
      });
      assert.equal(onAppearance.mock.callCount(), Number(isContinuity));
      assert.equal(applied.length, Number(acceptsTheme));
      if (acceptsTheme) {
        assert.equal(applied[0]?.requestKey, "current");
      } else {
        assert.deepEqual(parent.postMessage.mock.calls[0]?.arguments[0], {
          type: "film-theme-error",
          id,
          issues: [{ path: "", message: "film-unsupported" }],
          requestKey: "current",
        });
      }
    }
  } finally {
    await act(async () => {
      root.unmount();
    });
    Object.assign(globalThis, {
      ...previous,
      IS_REACT_ACT_ENVIRONMENT: undefined,
    });
    window.close();
  }
});
