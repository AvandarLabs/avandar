import { isPlainObject } from "@avandar/utils";
import { isWebAddress } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

/** Keeps visible optional text with its original spaces. */
export function readNonBlankBlockText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}

/** Converts plain Puck text using normal whitespace. */
export function makeBlockTextContentFromPuckText(
  value: unknown,
): DataPageDocument.Inline[] {
  if (typeof value !== "string") {
    return [];
  }

  const text = value.replace(/[ \t\r\n]+/g, " ").replace(/^ | $/g, "");
  return text === "" ? [] : [{ type: "text", text }];
}

function _convertList(options: {
  props: Readonly<GenericBlock["props"]>;
  getId: () => string;
}): DataPageDocument.TextBlock | undefined {
  const { props, getId } = options;
  if (!Array.isArray(props.items)) {
    return undefined;
  }
  const items = props.items.flatMap((item: unknown) => {
    return isPlainObject(item)
      ? [{ content: makeBlockTextContentFromPuckText(item.text) }]
      : [];
  });
  if (items.length === 0) {
    return undefined;
  }

  return {
    type: "list",
    id: getId(),
    list: { ordered: props.type === "ordered", items },
  };
}

function _convertAlignedText({
  block,
  getId,
}: Readonly<{
  block: GenericBlock;
  getId: () => string;
}>): DataPageDocument.TextBlock {
  const { props } = block;
  const { align, level, text } = props;
  const base = {
    id: getId(),
    content: makeBlockTextContentFromPuckText(text),
    ...(align === "right"
      ? { align: "end" as const }
      : align === "center"
        ? { align: "center" as const }
        : {}),
  };
  return block.type === "ParagraphBlock"
    ? { ...base, type: "paragraph" }
    : {
        ...base,
        type: "heading",
        level: level === 1 || level === 3 || level === 4 ? level : 2,
      };
}

function _convertImage({
  props,
  getId,
  changes,
}: Readonly<{
  props: GenericBlock["props"];
  getId: () => string;
  changes: ConversionChange[];
}>): DataPageDocument.ImageBlock {
  const id = getId();
  const url = typeof props.src === "string" ? props.src : "";
  const caption = readNonBlankBlockText(props.caption);
  const picture = isWebAddress(url) ? { url } : null;
  if (picture === null) {
    changes.push({
      blockId: id,
      kind: "web_address",
      detail: `The picture's address is not an HTTP or HTTPS URL: ${JSON.stringify(url)}.`,
    });
  }
  return {
    type: "image",
    id,
    picture,
    alt: typeof props.alt === "string" ? props.alt : "",
    ...(caption === undefined ? {} : { caption }),
  };
}

/** Converts one text or picture block, omitting a list that has no items. */
export function convertTextBlock(
  options: Readonly<{
    block: GenericBlock;
    getId: () => string;
    changes: ConversionChange[];
  }>,
): DataPageDocument.TextBlock | DataPageDocument.ImageBlock | undefined {
  const { block, getId, changes } = options;
  const { props } = block;
  switch (block.type) {
    case "HeadingBlock":
    case "ParagraphBlock": {
      return _convertAlignedText({ block, getId });
    }
    case "QuoteBlock": {
      const cite = readNonBlankBlockText(props.cite);
      return {
        type: "quote",
        id: getId(),
        content: makeBlockTextContentFromPuckText(props.quote),
        ...(cite === undefined ? {} : { cite }),
      };
    }
    case "ListBlock":
      return _convertList({ props, getId });
    case "CodeBlock": {
      const language = readNonBlankBlockText(props.language);
      return {
        type: "code",
        id: getId(),
        code: typeof props.code === "string" ? props.code : "",
        ...(language === undefined ? {} : { language }),
      };
    }
    case "DividerBlock":
      return { type: "divider", id: getId() };
    case "FigureBlock": {
      return _convertImage({ props, getId, changes });
    }
    default:
      return undefined;
  }
}
