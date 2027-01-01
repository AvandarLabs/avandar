import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

type Heading = Extract<DataPageDocument.TextBlock, { type: "heading" }>;
type Paragraph = Extract<DataPageDocument.TextBlock, { type: "paragraph" }>;
type Box = Extract<DataPageDocument.Block, { type: "container" }>;

/** Makes a heading for a reader test. */
export function makeHeading({
  level,
  text,
  id = "heading",
}: {
  level: Heading["level"];
  text: string;
  id?: string;
}): Heading {
  return { type: "heading", id, level, content: [{ type: "text", text }] };
}

/** Makes a paragraph from plain text or formatted inline nodes. */
export function makeParagraph(
  text: string | DataPageDocument.Inline[],
  id = "paragraph",
): Paragraph {
  return {
    type: "paragraph",
    id,
    content: typeof text === "string" ? [{ type: "text", text }] : text,
  };
}

/** Makes a box and its contents for a reader test. */
export function makeBox(box: Omit<Box, "type">): Box {
  return { ...box, type: "container" };
}
