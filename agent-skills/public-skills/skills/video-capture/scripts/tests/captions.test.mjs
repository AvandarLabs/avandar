import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

/** The lower part of the fake page, where a caption sits by default. */
const LOWER_RECT = { x: 0, y: 800, width: 1600, height: 200 };

describe("a caption, while the page's clock is paused", () => {
  it("shows again at the top after making way for what is in focus", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.overlay.caption("Saved");
    page.pauseClock();
    page.overlay.focus("click", LOWER_RECT);
    page.runTimers();
    const [caption] = page.getNodes("caption");
    assert.equal(caption.dataset.placement, "top");
    assert.equal(caption.style.opacity, "1");
  });

  it("sits at the bottom once a click there is no longer in focus", () => {
    const page = runOverlayInFakePage(buildOverlayScript("bug"));
    page.pauseClock();
    page.overlay.focus("click", LOWER_RECT, 2500);
    page.runTimers();
    page.overlay.caption("Saved");
    const [caption] = page.getNodes("caption");
    assert.equal(caption.dataset.placement, "bottom");
  });
});

describe("a caption in pr mode", () => {
  const getBadgeColor = ({ mode, step }) => {
    const page = runOverlayInFakePage(buildOverlayScript(mode));
    page.overlay.caption("The header says 2 open.", step);
    const [caption] = page.getNodes("caption");
    return caption.style.getPropertyValue("--vc-badge");
  };

  it("is red for the old version, green for what works differently, and blue for what is new", () => {
    assert.deepEqual(
      ["Before", "Now works", "Changed", "New"].map((step) => {
        return getBadgeColor({ mode: "pr", step });
      }),
      ["#e03131", "#2f9e44", "#2f9e44", "#1c7ed6"],
    );
  });

  it("has its color on both its edge and its badge", () => {
    const page = runOverlayInFakePage(buildOverlayScript("pr"));
    page.overlay.caption("The header says 2 open.", "Before");
    const [caption] = page.getNodes("caption");
    const classNames = [...caption.className.split(" "), "vc-step"];
    const { textContent: css } = page
      .getHost()
      .shadow.children.find((node) => node.tagName.toLowerCase() === "style");
    // The fake page applies no CSS, so match the rules that use the color to
    // the caption by class.
    const coloredProperties = css
      .split("\n")
      .filter((rule) => rule.includes("var(--vc-badge"))
      .filter((rule) => {
        const [selector] = rule.split("{");
        return selector
          .match(/[\w-]+/g)
          .every((className) => classNames.includes(className));
      })
      .map((rule) => rule.match(/([a-z]+):[^:;]*var\(--vc-badge/)[1]);
    assert.deepEqual(coloredProperties, ["border", "background"]);
  });

  it("gets its color however the badge is capitalized", () => {
    assert.equal(getBadgeColor({ mode: "pr", step: "NOW WORKS" }), "#2f9e44");
  });

  it("has no color when its badge does not say which side it is on", () => {
    assert.equal(getBadgeColor({ mode: "pr", step: "Step 1" }), "");
    assert.equal(getBadgeColor({ mode: "pr", step: null }), "");
  });

  it("keeps its color after a reload", () => {
    const { getNodes } = runOverlayInFakePage(buildOverlayScript("pr"), {
      seed: {
        version: 1,
        caption: { html: "Broken", step: "Before", position: "bottom" },
      },
    });
    const [caption] = getNodes("caption");
    assert.equal(caption.style.getPropertyValue("--vc-badge"), "#e03131");
  });

  it("leaves the badges of the other modes in their own color", () => {
    assert.equal(getBadgeColor({ mode: "bug", step: "Before" }), "");
    assert.equal(getBadgeColor({ mode: "showcase", step: "New" }), "");
  });
});
