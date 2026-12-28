import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { buildOverlayScript } from "../lib/overlay-script.mjs";
import { createFakeElement } from "./helpers/fake-element.mjs";
import { runOverlayInFakePage } from "./helpers/fake-overlay-page.mjs";

function _getCursorTransforms(host) {
  return host.shadow
    .getDescendants()
    .filter((node) => node.className?.includes("vc-cursor"))
    .map((node) => node.style.transform);
}

describe("buildOverlayScript", () => {
  it("declares the mode and inlines placement without export keywords", () => {
    const script = buildOverlayScript("bug");
    assert.match(script, /const VIDEO_CAPTURE_MODE = "bug";/);
    assert.match(script, /function chooseCaptionPlacement\(/);
    assert.doesNotMatch(script, /^export /m);
  });

  it("rejects an unknown mode", () => {
    assert.throws(() => buildOverlayScript("loud"), /Unknown mode "loud"/);
  });

  it("parses as a classic script", () => {
    assert.doesNotThrow(() => new vm.Script(buildOverlayScript("showcase")));
  });

  it("exits early in child iframes without creating an overlay or window API", () => {
    const script = buildOverlayScript("bug");
    const childWindow = {};
    childWindow.self = childWindow;
    childWindow.top = {};
    const context = vm.createContext({
      window: childWindow,
      document: {
        get readyState() {
          throw new Error("should not access document in child iframe");
        },
      },
    });
    assert.doesNotThrow(() => vm.runInContext(script, context));
    assert.equal(childWindow.__videoCapture, undefined);
  });

  it("draws inside a closed shadow root, so app locators never match it", () => {
    const { host } = runOverlayInFakePage(buildOverlayScript("bug"));
    assert.equal(host.shadowMode, "closed");
  });

  it("boxes the element it is given", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const rect = { x: 100, y: 200, width: 300, height: 40 };
    const element = createFakeElement({ tagName: "button", rect });

    assert.deepEqual({ ...overlay.boxElement(element, { id: "box-1" }) }, rect);

    const [frame] = getNodes("box-1");
    assert.equal(frame.style.left, "94px");
    assert.equal(frame.style.top, "194px");
    assert.equal(frame.style.width, "312px");
    assert.equal(frame.style.height, "52px");
  });

  it("zooms into an inert copy that swaps an iframe for a placeholder", () => {
    const { overlay, getNodes, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({ tagName: "section" });
    element.append(
      createFakeElement({ tagName: "iframe", computed: { display: "inline" } }),
    );

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const [frame] = getNodes("zoom-1");
    const zoom = getZoomScope("zoom-1");
    const [copy] = zoom.querySelectorAll("section");
    assert.equal(frame.inert, true);
    assert.deepEqual(
      copy.children.map((child) => child.tagName),
      ["DIV"],
    );
    assert.equal(copy.children[0].style.display, "inline-block");
    assert.equal(element.children[0].tagName, "IFRAME");
  });

  it("leaves the numbers of a zoomed ordered list to the browser", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const list = createFakeElement({ tagName: "ol" });
    list.append(
      createFakeElement({ tagName: "li" }),
      createFakeElement({ tagName: "li" }),
    );

    overlay.zoomElement(list, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    assert.deepEqual(
      zoom.querySelectorAll("li").map((item) => item.getAttribute("value")),
      [null, null],
    );
  });

  [
    { name: "counts the items before it", items: [{}, {}, {}], number: "3" },
    {
      name: "starts where the list does",
      list: { start: "5" },
      items: [{}, {}, {}],
      number: "7",
    },
    {
      name: "counts down a reversed list",
      list: { reversed: "" },
      items: [{}, {}, {}, {}],
      number: "2",
    },
    {
      name: "goes on from an item with its own value",
      items: [{}, { value: "10" }, {}],
      number: "11",
    },
    {
      name: "skips an item the app hides",
      items: [{}, { display: "none" }, {}],
      number: "2",
    },
  ].forEach(({ name, list: listAttributes = {}, items, number }) => {
    it(`keeps the number of a list item zoomed alone: ${name}`, () => {
      const { overlay, getZoomScope } = runOverlayInFakePage(
        buildOverlayScript("bug"),
      );
      const list = createFakeElement({ tagName: "ol" });
      Object.entries(listAttributes).forEach(([key, value]) => {
        list.setAttribute(key, value);
      });
      items.forEach(({ display = "list-item", value }) => {
        const item = createFakeElement({
          tagName: "li",
          computed: { display },
        });
        if (value) {
          item.setAttribute("value", value);
        }
        // An inner list has numbers of its own.
        const innerList = createFakeElement({ tagName: "ol" });
        innerList.append(
          createFakeElement({ tagName: "li", computed: { display } }),
        );
        item.append(innerList);
        list.append(item);
      });

      overlay.zoomElement(list.children[2], { id: "zoom-1", x: 10, y: 20 });

      const [copy, innerCopy] = getZoomScope("zoom-1").querySelectorAll("li");
      assert.equal(copy.getAttribute("value"), number);
      assert.equal(innerCopy.getAttribute("value"), null);
    });
  });

  it("zooms a file input with its chosen file, and a text input with its text", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const files = [{ name: "notes.txt" }];
    const form = createFakeElement({ tagName: "form" });
    form.append(
      createFakeElement({ tagName: "input", type: "file", files }),
      createFakeElement({ tagName: "input", type: "text", value: "typed" }),
    );

    overlay.zoomElement(form, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    const [fileInput, textInput] = zoom.querySelectorAll("input");
    assert.equal(fileInput.files, files);
    assert.equal(textInput.value, "typed");
  });

  it("keeps every option chosen in a zoomed select", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const select = createFakeElement({
      tagName: "select",
      multiple: true,
      value: "a",
      selectedIndex: 0,
    });
    // Two options can share a value, so only the option itself tells.
    [true, false, true].forEach((selected) => {
      select.append(
        createFakeElement({ tagName: "option", value: "a", selected }),
      );
    });

    overlay.zoomElement(select, { id: "zoom-1", x: 10, y: 20 });

    const options = getZoomScope("zoom-1").querySelectorAll("option");
    assert.deepEqual(
      options.map((option) => option.selected),
      [true, false, true],
    );
  });

  it("zooms a select with nothing chosen as an empty one", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const select = createFakeElement({ tagName: "select", selectedIndex: -1 });
    select.append(createFakeElement({ tagName: "option", selected: false }));

    overlay.zoomElement(select, { id: "zoom-1", x: 10, y: 20 });

    const [copy] = getZoomScope("zoom-1").querySelectorAll("select");
    assert.equal(copy.selectedIndex, -1);
  });

  it("mounts no zoom frame when the copy cannot be built", () => {
    const { overlay, host } = runOverlayInFakePage(buildOverlayScript("bug"));
    const broken = createFakeElement({ tagName: "section" });
    Object.defineProperty(broken, "computed", {
      get: () => {
        throw new Error("no style");
      },
    });

    assert.throws(
      () => overlay.zoomElement(broken, { id: "zoom-1", x: 10, y: 20 }),
      /no style/,
    );
    assert.deepEqual(
      host.shadow
        .getDescendants()
        .filter((node) => node.className?.includes("vc-zoom")),
      [],
    );
  });

  it("zooms a custom element as a plain one, so the app's code never runs", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({ tagName: "section" });
    const customElement = createFakeElement({ tagName: "app-badge" });
    customElement.append(createFakeElement({ tagName: "b" }));
    element.append(customElement);

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    assert.deepEqual(zoom.querySelectorAll("app-badge"), []);
    assert.equal(zoom.querySelectorAll("b").length, 1);
  });

  it("zooms an SVG symbol without running the app's code in it", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const icon = createFakeElement({ tagName: "svg" });
    const symbol = createFakeElement({
      tagName: "symbol",
      computed: { fill: "rgb(0, 0, 0)" },
      style: { cssText: "overflow: visible" },
    });
    const customElement = createFakeElement({ tagName: "app-badge" });
    const path = createFakeElement({
      tagName: "path",
      computed: { fill: "rgb(0, 0, 0)" },
    });
    path.setAttribute("onclick", "save()");
    path.setAttribute("d", "M0 0h9");
    // Metadata of another XML namespace has no styles.
    const metadata = createFakeElement({ tagName: "rdf", style: undefined });
    symbol.append(customElement, metadata, path);
    icon.append(symbol);

    overlay.zoomElement(icon, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    const [symbolCopy, pathCopy] = zoom.querySelectorAll("symbol, path");
    assert.deepEqual(zoom.querySelectorAll("app-badge, rdf"), []);
    assert.equal(pathCopy.getAttribute("onclick"), null);
    assert.equal(pathCopy.getAttribute("d"), "M0 0h9");
    // Each `<use>` gives a symbol its colors, so none are frozen onto it.
    assert.equal(symbolCopy.style.cssText, "overflow: visible");
    assert.equal(symbolCopy.style.fill, undefined);
    assert.equal(pathCopy.style.fill, undefined);
  });

  it("zooms only what the app shows, with every style it has", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({ tagName: "section" });
    element.append(
      createFakeElement({ tagName: "i", computed: { display: "none" } }),
      createFakeElement({
        tagName: "b",
        computed: { visibility: "hidden", "clip-path": "inset(50%)" },
      }),
    );

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    const [copy] = zoom.querySelectorAll("b");
    assert.deepEqual(zoom.querySelectorAll("i"), []);
    assert.equal(copy.style.visibility, "hidden");
    assert.equal(copy.style["clip-path"], "inset(50%)");
    assert.equal(copy.style.animation, "none");
  });

  it("redraws generated content such as a check mark in a zoom", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({
      tagName: "section",
      pseudoStyles: { "::before": { content: '"done"', color: "green" } },
    });

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    const [copy] = zoom.querySelectorAll("section");
    const [rules] = zoom.querySelectorAll("style");
    assert.equal(
      rules.textContent,
      `[data-vc-copy="${copy.dataset.vcCopy}"]::before{content:"done";color:green;animation:none;transition:none}`,
    );
  });

  it("gives each zoom its own scope, so a later one never changes it", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({
      tagName: "section",
      pseudoStyles: { "::before": { content: '"done"' } },
    });
    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });
    element.pseudoStyles = { "::before": { content: '"failed"' } };
    overlay.zoomElement(element, { id: "zoom-2", x: 10, y: 400 });

    const [firstNodes, secondNodes] = ["zoom-1", "zoom-2"].map((id) => {
      return getZoomScope(id).querySelectorAll("style, section");
    });
    assert.equal(firstNodes.length, 2);
    assert.match(firstNodes[0].textContent, /content:"done"/);
    assert.doesNotMatch(firstNodes[0].textContent, /failed/);
    assert.match(secondNodes[0].textContent, /content:"failed"/);
  });

  it("drops names from a zoom, so its radio buttons form no group", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const radio = createFakeElement({ tagName: "input", type: "radio" });
    radio.setAttribute("name", "plan");
    radio.setAttribute("class", "choice");

    overlay.zoomElement(radio, { id: "zoom-1", x: 10, y: 20 });

    const [copy] = getZoomScope("zoom-1").querySelectorAll("input");
    assert.equal(copy.getAttribute("name"), null);
    assert.equal(copy.getAttribute("class"), "choice");
  });

  it("zooms an image with the source the browser chose for it", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const picture = createFakeElement({ tagName: "picture" });
    const image = createFakeElement({
      tagName: "img",
      currentSrc: "https://app.test/wide.webp",
    });
    image.setAttribute("src", "fallback.png");
    image.setAttribute("srcset", "narrow.png 1x");
    image.setAttribute("alt", "Chart");
    picture.append(createFakeElement({ tagName: "source" }), image);

    overlay.zoomElement(picture, { id: "zoom-1", x: 10, y: 20 });

    const zoom = getZoomScope("zoom-1");
    const [copy] = zoom.querySelectorAll("img");
    assert.deepEqual(zoom.querySelectorAll("source"), []);
    assert.equal(copy.getAttribute("src"), "https://app.test/wide.webp");
    assert.equal(copy.getAttribute("srcset"), null);
    assert.equal(copy.getAttribute("alt"), "Chart");
  });

  it("scrolls a zoomed panel to what the app shows in it", () => {
    const { overlay, getZoomScope } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const element = createFakeElement({ tagName: "section" });
    element.append(
      createFakeElement({ tagName: "textarea", scrollTop: 120, scrollLeft: 4 }),
    );

    overlay.zoomElement(element, { id: "zoom-1", x: 10, y: 20 });

    const [copy] = getZoomScope("zoom-1").querySelectorAll("textarea");
    assert.equal(copy.scrollTop, 120);
    assert.equal(copy.scrollLeft, 4);
  });

  it("puts what is behind a see-through element behind its zoom", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const createPanel = (color) => {
      return createFakeElement({
        tagName: "section",
        computed: { "background-color": color },
      });
    };
    const page = createPanel("rgb(255, 255, 255)");
    const dark = createPanel("rgb(20, 20, 30)");
    const tint = createPanel("rgba(255, 255, 255, 0.1)");
    const text = createPanel("rgba(0, 0, 0, 0)");
    const badge = createPanel("rgb(250, 200, 0)");
    page.append(dark);
    dark.append(tint);
    tint.append(text, badge);

    overlay.zoomElement(text, { id: "zoom-1", x: 10, y: 20 });
    overlay.zoomElement(badge, { id: "zoom-2", x: 10, y: 400 });

    assert.equal(
      getNodes("zoom-1")[0].style.backgroundImage,
      "linear-gradient(rgba(255, 255, 255, 0.1),rgba(255, 255, 255, 0.1)),linear-gradient(rgb(20, 20, 30),rgb(20, 20, 30))",
    );
    assert.equal(getNodes("zoom-2")[0].style.backgroundImage, "");
  });

  it("refuses to zoom part of an SVG, which draws nothing on its own", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    const label = createFakeElement({
      tagName: "text",
      ownerSVGElement: createFakeElement({ tagName: "svg" }),
    });
    assert.throws(
      () => overlay.zoomElement(label, { id: "zoom-1", x: 10, y: 20 }),
      /Zoom the whole <svg>/,
    );
    assert.deepEqual(getNodes("zoom-1"), []);
  });

  it("starts a new page with the seeded caption and cursor", () => {
    const { host, getNodes } = runOverlayInFakePage(buildOverlayScript("bug"), {
      seed: {
        version: 1,
        caption: { html: "Saved", step: null, position: "bottom" },
        cursor: { x: 120, y: 140 },
      },
    });
    assert.deepEqual(
      getNodes("caption").map((node) => node.innerHTML),
      ["Saved"],
    );
    assert.deepEqual(_getCursorTransforms(host), ["translate(116px, 137px)"]);
  });

  describe("on a page that is still loading", () => {
    const seed = {
      version: 1,
      caption: { html: "Saved", step: null, position: "bottom" },
      cursor: { x: 120, y: 140 },
    };
    const getCaptions = (page) => {
      return page.getNodes("caption").map((node) => node.innerHTML);
    };

    it("draws the seeded caption as soon as there is a body", () => {
      const page = runOverlayInFakePage(buildOverlayScript("bug"), {
        isLoading: true,
      });
      page.addBody(seed);
      assert.deepEqual(getCaptions(page), ["Saved"]);
      page.finishLoading();
      assert.deepEqual(getCaptions(page), ["Saved"]);
    });

    it("stays behind the page's own elements, which its styles and scripts may count", () => {
      const page = runOverlayInFakePage(buildOverlayScript("bug"), {
        isLoading: true,
      });
      page.addBody(seed);
      const heading = createFakeElement({ tagName: "h1" });
      page.body.append(heading);
      page.notifyObservers();
      assert.equal(page.body.children[0], heading);
      assert.equal(page.body.children.length, 2);
    });

    it("moves without leaving the page, which would replay its animations", () => {
      const page = runOverlayInFakePage(buildOverlayScript("bug"), {
        isLoading: true,
      });
      page.addBody(seed);
      const [overlayHost] = page.body.children;
      overlayHost.remove = () => assert.fail("the overlay left the page");
      page.body.append(createFakeElement({ tagName: "h1" }));
      page.notifyObservers();
      assert.equal(page.body.lastChild, overlayHost);
    });

    it("gives way to a page that keeps its own element last", () => {
      const page = runOverlayInFakePage(buildOverlayScript("bug"), {
        isLoading: true,
      });
      page.addBody(seed);
      const footer = createFakeElement({ tagName: "footer" });
      Array.from({ length: 2000 }).forEach(() => {
        page.body.append(footer);
        page.notifyObservers();
      });
      assert.equal(page.body.lastChild, footer);
      assert.deepEqual(getCaptions(page), ["Saved"]);
    });

    it("draws again after the page replaces its content", () => {
      const page = runOverlayInFakePage(buildOverlayScript("bug"), {
        isLoading: true,
      });
      page.addBody(seed);
      page.body.children[0].remove();
      page.finishLoading();
      assert.deepEqual(getCaptions(page), ["Saved"]);
    });
  });

  it("starts a page without a seed at the default cursor point", () => {
    const { host, getNodes } = runOverlayInFakePage(buildOverlayScript("bug"));
    assert.deepEqual(getNodes("caption"), []);
    assert.deepEqual(_getCursorTransforms(host), ["translate(988px, 577px)"]);
  });

  it("lets the recorder's current state replace the seed", () => {
    const { overlay, host, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
      {
        seed: {
          version: 1,
          caption: { html: "Saved", step: null, position: "bottom" },
          cursor: { x: 120, y: 140 },
        },
      },
    );
    overlay.syncState({ caption: null, cursor: { x: 20, y: 40 } });
    assert.deepEqual(getNodes("caption"), []);
    assert.deepEqual(_getCursorTransforms(host), ["translate(16px, 37px)"]);
  });

  it("never touches the app's session storage", () => {
    const { overlay, storageAccesses } = runOverlayInFakePage(
      buildOverlayScript("bug"),
      { seed: { version: 1, caption: null, cursor: { x: 120, y: 140 } } },
    );
    overlay.caption("Saved");
    overlay.moveCursor(120, 141);
    overlay.clear([]);
    overlay.syncState({ caption: null, cursor: { x: 20, y: 40 } });
    assert.deepEqual(storageAccesses, []);
  });

  it("restores the recorder's caption on a new page", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    overlay.syncState({
      caption: { html: "Saved", step: null, position: "bottom" },
    });
    assert.deepEqual(
      getNodes("caption").map((node) => node.innerHTML),
      ["Saved"],
    );
  });

  it("keeps a caption set on the current page over the recorder's older one", () => {
    const { overlay, getNodes } = runOverlayInFakePage(
      buildOverlayScript("bug"),
    );
    overlay.caption("Newer");
    overlay.syncState({
      caption: { html: "Older", step: null, position: "bottom" },
    });
    assert.deepEqual(
      getNodes("caption").map((node) => node.innerHTML),
      ["Newer"],
    );
  });
});
