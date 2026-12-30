import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCardHtml,
  captionToHtml,
  captionToPlainText,
} from "../lib/markup.mjs";

describe("captionToHtml", () => {
  it("escapes HTML and turns **bold** into <b>", () => {
    assert.equal(
      captionToHtml("Click **Save** <now>"),
      "Click <b>Save</b> &lt;now&gt;",
    );
  });
});

describe("captionToPlainText", () => {
  it("drops the bold markers and prefixes the step", () => {
    assert.equal(
      captionToPlainText("Click **Save**", "Step 2"),
      "Step 2: Click Save",
    );
  });

  it("returns the text alone without a step", () => {
    assert.equal(captionToPlainText("Done"), "Done");
  });
});

describe("buildCardHtml", () => {
  it("escapes the title and every row's label and value", () => {
    const html = buildCardHtml({
      title: "A <b> bug",
      rows: [
        ["Expected <i>", "x < y"],
        ["Actual & more", '"quoted"'],
      ],
    });
    assert.match(html, /<h1>A &lt;b&gt; bug<\/h1>/);
    assert.match(html, /<td>Expected &lt;i&gt;<\/td><td>x &lt; y<\/td>/);
    assert.match(
      html,
      /<td>Actual &amp; more<\/td><td>&quot;quoted&quot;<\/td>/,
    );
  });

  it("renders bullet points when given", () => {
    const html = buildCardHtml({ title: "Done", points: ["One", "Two"] });
    assert.match(html, /<li>One<\/li><li>Two<\/li>/);
  });
});
