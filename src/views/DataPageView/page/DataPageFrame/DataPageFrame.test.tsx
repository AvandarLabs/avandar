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
});
