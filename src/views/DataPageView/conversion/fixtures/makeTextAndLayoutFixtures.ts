import type { PBlockPropsRegistry } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

type BlockFixture<Type extends keyof PBlockPropsRegistry> = {
  type: Type;
  props: PBlockPropsRegistry[Type] & { id: string };
};

/** Builds a saved heading for tests of block conversion. */
export function makeHeading(
  props: Readonly<Partial<BlockFixture<"HeadingBlock">["props"]>> = {},
): BlockFixture<"HeadingBlock"> {
  return {
    type: "HeadingBlock",
    props: {
      id: "heading",
      align: "left",
      level: 2,
      text: "Summary",
      ...props,
    },
  };
}

/** Builds a saved paragraph for testing text or a populated layout slot. */
export function makeParagraph(
  props: Readonly<Partial<BlockFixture<"ParagraphBlock">["props"]>> = {},
): BlockFixture<"ParagraphBlock"> {
  return {
    type: "ParagraphBlock",
    props: {
      id: "paragraph",
      align: "left",
      text: "Cases fell in March.",
      ...props,
    },
  };
}

/** Builds a saved quote for testing the text and its attribution. */
export function makeQuote(
  props: Readonly<Partial<BlockFixture<"QuoteBlock">["props"]>> = {},
): BlockFixture<"QuoteBlock"> {
  return {
    type: "QuoteBlock",
    props: {
      id: "quote",
      quote: "Rates vary by county.",
      cite: "Annual report",
      ...props,
    },
  };
}

/** Builds a saved list for testing list item conversion. */
export function makeList(
  props: Readonly<Partial<BlockFixture<"ListBlock">["props"]>> = {},
): BlockFixture<"ListBlock"> {
  return {
    type: "ListBlock",
    props: {
      id: "list",
      type: "ordered",
      items: [{ text: "Collect reports" }, { text: "Compare totals" }],
      ...props,
    },
  };
}

/** Builds a saved code block for testing code and language conversion. */
export function makeCode(
  props: Readonly<Partial<BlockFixture<"CodeBlock">["props"]>> = {},
): BlockFixture<"CodeBlock"> {
  return {
    type: "CodeBlock",
    props: {
      id: "code",
      code: "SELECT count(*) FROM cases",
      language: "sql",
      ...props,
    },
  };
}

/** Builds a saved divider for testing its position among other blocks. */
export function makeDivider(
  props: Readonly<Partial<BlockFixture<"DividerBlock">["props"]>> = {},
): BlockFixture<"DividerBlock"> {
  return { type: "DividerBlock", props: { id: "divider", ...props } };
}

/** Builds a saved picture for testing its address and descriptive text. */
export function makeFigure(
  props: Readonly<Partial<BlockFixture<"FigureBlock">["props"]>> = {},
): BlockFixture<"FigureBlock"> {
  return {
    type: "FigureBlock",
    props: {
      id: "figure",
      src: "https://example.org/county-map.png",
      alt: "Map of counties",
      caption: "Reporting counties",
      ...props,
    },
  };
}

/** Builds a saved callout for testing its tone, title, and text. */
export function makeCallout(
  props: Readonly<Partial<BlockFixture<"CalloutBlock">["props"]>> = {},
): BlockFixture<"CalloutBlock"> {
  return {
    type: "CalloutBlock",
    props: {
      id: "callout",
      tone: "info",
      title: "Provisional counts",
      body: "March totals may change.",
      ...props,
    },
  };
}

/** Builds a saved card with overridable nested content. */
export function makeCard(
  props: Readonly<Partial<BlockFixture<"Card">["props"]>> = {},
): BlockFixture<"Card"> {
  return {
    type: "Card",
    props: {
      id: "card",
      title: "Case totals",
      content: [makeParagraph({ id: "card-paragraph" })],
      ...props,
    },
  };
}

/** Builds a saved section for testing its content, width, and padding. */
export function makeSection(
  props: Readonly<Partial<BlockFixture<"Section">["props"]>> = {},
): BlockFixture<"Section"> {
  return {
    type: "Section",
    props: {
      id: "section",
      content: [makeParagraph({ id: "section-paragraph" })],
      background: "subtle",
      maxWidth: "normal",
      padding: "md",
      ...props,
    },
  };
}

/** Builds saved columns with overridable content, including unused slots. */
export function makeColumns(
  props: Readonly<Partial<BlockFixture<"Columns">["props"]>> = {},
): BlockFixture<"Columns"> {
  return {
    type: "Columns",
    props: {
      id: "columns",
      collapseAt: "sm",
      gap: "md",
      numColumns: 2,
      leftSpan: 1,
      rightSpan: 1,
      col1: [makeParagraph({ id: "column-first" })],
      col2: [makeParagraph({ id: "column-second" })],
      col3: [],
      col4: [],
      col5: [],
      col6: [],
      col7: [],
      col8: [],
      col9: [],
      col10: [],
      col11: [],
      col12: [],
      ...props,
    },
  };
}

/** Builds a saved grid for testing rows, cells, and unused slots. */
export function makeGrid(
  props: Readonly<Partial<BlockFixture<"Grid">["props"]>> = {},
): BlockFixture<"Grid"> {
  return {
    type: "Grid",
    props: {
      id: "grid",
      numRows: 2,
      numColumns: 2,
      gap: "md",
      r1c1: [makeParagraph({ id: "grid-first" })],
      r1c2: [makeParagraph({ id: "grid-second" })],
      r2c1: [makeParagraph({ id: "grid-third" })],
      r2c2: [makeParagraph({ id: "grid-fourth" })],
      ...props,
    },
  };
}

/** Builds a saved sidebar layout for testing widths and reading order. */
export function makeSidebarLayout(
  props: Readonly<Partial<BlockFixture<"SidebarLayout">["props"]>> = {},
): BlockFixture<"SidebarLayout"> {
  return {
    type: "SidebarLayout",
    props: {
      id: "sidebar-layout",
      sidebarPosition: "left",
      sidebarSpan: 4,
      collapseAt: "sm",
      gap: "md",
      sidebar: [makeParagraph({ id: "sidebar-aside" })],
      main: [makeParagraph({ id: "sidebar-main" })],
      ...props,
    },
  };
}
