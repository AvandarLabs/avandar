/** Checks page appearance attributes on the shared frame. */
import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataPageFrame } from "./DataPageFrame";

describe("DataPageFrame", () => {
  it("exposes width, theme and typography on the same frame", () => {
    const { container } = render(
      <DataPageFrame
        style={{ width: "narrow", theme: "ocean", typography: "serif" }}
      >
        <p>Text</p>
      </DataPageFrame>,
    );
    expect(container.firstElementChild).toHaveAttribute(
      "data-page-width",
      "narrow",
    );
    expect(container.firstElementChild).toHaveAttribute(
      "data-page-theme",
      "ocean",
    );
    expect(container.firstElementChild).toHaveAttribute(
      "data-page-typography",
      "serif",
    );
  });
  it("does not import the editor", () => {
    const source = readFileSync(
      "src/views/DataPageView/page/DataPageFrame/DataPageFrame.tsx",
      "utf8",
    );
    expect(source).not.toContain("@tiptap/");
  });
  it("references the theme and heading tokens in the text and title stylesheets", () => {
    const text = readFileSync(
      "src/views/DataPageView/blocks/TextBlocks.module.css",
      "utf8",
    );
    const title = readFileSync(
      "src/views/DataPageView/page/PageHeader/PageTitle/PageTitle.module.css",
      "utf8",
    );
    expect(text).toContain("var(--page-heading-font");
    expect(text).toContain("var(--page-title-color");
    expect(text).toContain("var(--page-accent");
    expect(title).toContain("var(--page-heading-font");
    expect(title).toContain("var(--page-title-color");
  });
  it("shares gadget height rules for the editor and reader", () => {
    const text = readFileSync(
      "src/views/DataPageView/blocks/TextBlocks.module.css",
      "utf8",
    );
    expect(text).toMatch(
      /:where\(\[data-page-gadget\]\)\s*\{[^}]*block-size:\s*var\(--block-height,\s*var\(--usual-height,\s*auto\)\)/s,
    );
    expect(text).toMatch(
      /:where\(\[data-page-gadget\]:has\(\[data-grows\]\)\)\s*\{[^}]*block-size:\s*auto;[^}]*min-block-size:\s*var\(--block-height,\s*0\)/s,
    );
  });
  it("uses the same ligature convention for editor and reader text", () => {
    const text = readFileSync(
      "src/views/DataPageView/blocks/TextBlocks.module.css",
      "utf8",
    );
    expect(text).toMatch(
      /\.textBlocks\s*\{[^}]*font-variant-ligatures:\s*none/s,
    );
  });
  it("gives a number's read-only title the same weight as its editable title", () => {
    const title = readFileSync(
      "src/views/DataPageView/gadgets/GadgetFrame/GadgetTitleLine.module.css",
      "utf8",
    );
    expect(title).toMatch(/\.number\s*\{[^}]*font-weight:\s*650/s);
  });
  it("does not reserve editing toolbar space in a read-only page", () => {
    const title = readFileSync(
      "src/views/DataPageView/gadgets/GadgetFrame/GadgetTitleLine.module.css",
      "utf8",
    );
    expect(title).toMatch(
      /\[aria-readonly="true"\][^{]*\[data-gadget-toolbar\][^{]*\{[^}]*display:\s*none/s,
    );
  });
  it("aligns read-only title metrics without shrinking editable targets", () => {
    const title = readFileSync(
      "src/views/DataPageView/gadgets/GadgetFrame/GadgetTitleLine.module.css",
      "utf8",
    );
    expect(title).toMatch(/\.input textarea\s*\{[^}]*line-height:\s*22px/s);
    expect(title).toMatch(/\.title\s*\{[^}]*line-height:\s*22px/s);
    expect(title).toMatch(/\.number\s*\{[^}]*line-height:\s*20px/s);
    expect(title).toMatch(
      /\.numberInput textarea\s*\{[^}]*line-height:\s*20px/s,
    );
    expect(title).toMatch(
      /\[aria-readonly="true"\][^{]*\.input textarea\s*\{[^}]*min-block-size:\s*0/s,
    );
  });
  it("keeps gadget titles at the page's logical start", () => {
    const title = readFileSync(
      "src/views/DataPageView/gadgets/GadgetFrame/GadgetTitleLine.module.css",
      "utf8",
    );
    expect(title).toMatch(
      /\.line\s*>\s*:is\(\.title,\s*\.number\)\s*\{[^}]*text-align:\s*start;[^}]*unicode-bidi:\s*normal/s,
    );
  });
});
