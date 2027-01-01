// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { preProcessFile } from "typescript";
import { afterEach, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { PageCoverPicture } from "../PageCoverPicture/PageCoverPicture";
import { PageLogoPicture } from "../PageLogoPicture/PageLogoPicture";
import { ImageBlock } from "./ImageBlock";
import type { ReactNode } from "react";

afterEach(cleanup);
function _render(children: ReactNode) {
  return render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    </I18nProvider>,
  );
}

it("renders no empty picture block", () => {
  const view = _render(
    <ImageBlock
      block={{ type: "image", id: "empty", picture: null, alt: "" }}
    />,
  );
  expect(view.container.innerHTML).toBe("");
});

it.each([PageCoverPicture, PageLogoPicture])(
  "hides undescribed missing header pictures for readers, but not authors",
  (Component) => {
    const picture = { picture: { fileId: "missing" }, alt: "   " };
    const reader = _render(<Component picture={picture} />);
    expect(reader.container.innerHTML).toBe("");
    reader.unmount();
    _render(<Component picture={picture} isOptional={false} />);
    expect(
      screen.getByRole("img", { name: "Picture without a description" }),
    ).toBeTruthy();
  },
);

it.each([PageCoverPicture, PageLogoPicture])(
  "shows a missing header picture's description",
  (Component) => {
    _render(
      <Component picture={{ picture: { fileId: "missing" }, alt: "A tree" }} />,
    );
    expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy();
  },
);

it("marks a visible reader cover wide but not a logo", () => {
  const picture = { picture: { fileId: "missing" }, alt: "A tree" };
  const cover = _render(<PageCoverPicture picture={picture} />);
  expect(cover.container.querySelector("[data-page-wide]")).toBeTruthy();
  cover.unmount();
  const logo = _render(<PageLogoPicture picture={picture} />);
  expect(logo.container.querySelector("[data-page-wide]")).toBeNull();
});

it("does not couple reader blocks to the editor", () => {
  const files = import.meta.glob<string>(
    ["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"],
    { eager: true, query: "?raw", import: "default" },
  );
  expect(Object.keys(files)).toEqual(
    expect.arrayContaining([
      "./ImageBlock.tsx",
      "../PageCoverPicture/PageCoverPicture.tsx",
      "../PageLogoPicture/PageLogoPicture.tsx",
    ]),
  );

  const editorImports = Object.entries(files).flatMap(([filename, source]) => {
    const { importedFiles } = preProcessFile(source, true, true);
    return importedFiles
      .filter(({ fileName }) => {
        return fileName.startsWith("@tiptap/");
      })
      .map(({ fileName }) => {
        return `${filename}: ${fileName}`;
      });
  });
  expect(editorImports).toEqual([]);
});

it.each([PageCoverPicture, PageLogoPicture])(
  "renders no null header picture",
  (Component) => {
    const view = _render(<Component picture={{ picture: null, alt: "" }} />);
    expect(view.container.innerHTML).toBe("");
  },
);

it.each([PageCoverPicture, PageLogoPicture])(
  "shows described missing pictures for authors",
  (Component) => {
    _render(
      <Component
        picture={{ picture: { fileId: "missing" }, alt: "A tree" }}
        isOptional={false}
      />,
    );
    expect(screen.getByRole("img", { name: "A tree" })).toBeTruthy();
  },
);

it("keeps the picture and caption sized within a lone drawing", () => {
  const css = readFileSync(
    "src/views/DataPageView/blocks/ImageBlock/ImageBlock.module.css",
    "utf8",
  );
  expect(css).toMatch(
    /\[data-lone-drawing\] \.imageBlock\s*\{[^}]*block-size:\s*100%/,
  );
  expect(css).toMatch(/\[data-lone-drawing\][^{]+\{[^}]*flex:\s*1/);
  expect(css).toMatch(
    /\[data-lone-drawing\] \.imageBlockCaption\s*\{[^}]*flex:\s*none/,
  );
  expect(css).toMatch(/\[data-tile-id\]:has\([^}]+--block-gap:\s*24px/);
});

it("aligns the caption with the start of the centered picture", () => {
  const css = readFileSync(
    "src/views/DataPageView/blocks/ImageBlock/ImageBlock.module.css",
    "utf8",
  );
  const rule = css.match(/\.imageBlock\s*\{([^}]*)\}/)?.[1];
  expect(rule).toMatch(/margin:\s*0 auto;/);
  expect(rule).toMatch(
    /(?:^|[;\s])inline-size:\s*min\(100%, var\(--picture-width, 100%\)\)/,
  );
  expect(css).toMatch(/\.imageBlockCaption\s*\{[^}]*align-self:\s*start/);
});

it("sizes an unsized picture and its caption as a centered unit", () => {
  const css = readFileSync(
    "src/views/DataPageView/blocks/ImageBlock/ImageBlock.module.css",
    "utf8",
  );
  const rule = css.match(
    /\.imageBlock:has\(> :where\(img:not\(\[width\]\)\)\)\s*\{([^}]*)\}/,
  )?.[1];
  expect(rule).toMatch(/(?:^|[;\s])inline-size:\s*fit-content;/);
  expect(rule).toMatch(/max-inline-size:\s*100%/);
});
