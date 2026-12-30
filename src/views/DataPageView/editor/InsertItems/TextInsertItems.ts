import { msg } from "@lingui/core/macro";
import {
  IconBlockquote,
  IconCode,
  IconH1,
  IconH2,
  IconH3,
  IconLetterT,
  IconList,
  IconListNumbers,
  IconSeparator,
} from "@tabler/icons-react";
import { uuid } from "$/lib/uuid";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";

function _makeHeading(level: 1 | 2 | 3): () => DataPageDocument.Block {
  return () => {
    return { type: "heading", id: uuid(), level, content: [] };
  };
}

function _makeList(ordered: boolean): () => DataPageDocument.Block {
  return () => {
    return {
      type: "list",
      id: uuid(),
      list: { ordered, items: [{ content: [] }] },
    };
  };
}

/** Everything people can add that they then type in, and the divider. */
export const TextInsertItems: readonly InsertItem[] = [
  {
    id: "text",
    group: "text",
    label: msg`Text`,
    icon: IconLetterT,
    keywords: msg`paragraph write plain`,
    makeBlock: () => {
      return { type: "paragraph", id: uuid(), content: [] };
    },
  },
  {
    id: "heading1",
    group: "text",
    label: msg`Large heading`,
    icon: IconH1,
    keywords: msg`title section h1`,
    typed: "#",
    isSuggested: true,
    makeBlock: _makeHeading(1),
  },
  {
    id: "heading2",
    group: "text",
    label: msg`Medium heading`,
    icon: IconH2,
    keywords: msg`title section h2`,
    typed: "##",
    makeBlock: _makeHeading(2),
  },
  {
    id: "heading3",
    group: "text",
    label: msg`Small heading`,
    icon: IconH3,
    keywords: msg`title section h3`,
    typed: "###",
    makeBlock: _makeHeading(3),
  },
  {
    id: "bulletedList",
    group: "text",
    label: msg`Bulleted list`,
    icon: IconList,
    keywords: msg`points bullets`,
    typed: "-",
    isSuggested: true,
    makeBlock: _makeList(false),
  },
  {
    id: "numberedList",
    group: "text",
    label: msg`Numbered list`,
    icon: IconListNumbers,
    keywords: msg`steps order`,
    typed: "1.",
    makeBlock: _makeList(true),
  },
  {
    id: "quote",
    group: "text",
    label: msg`Quote`,
    icon: IconBlockquote,
    keywords: msg`said citation`,
    typed: ">",
    makeBlock: () => {
      return { type: "quote", id: uuid(), content: [] };
    },
  },
  {
    id: "code",
    group: "text",
    label: msg`Code`,
    icon: IconCode,
    keywords: msg`program monospace`,
    typed: "```",
    makeBlock: () => {
      return { type: "code", id: uuid(), code: "" };
    },
  },
  {
    id: "divider",
    group: "text",
    label: msg`Divider`,
    icon: IconSeparator,
    keywords: msg`line rule separator`,
    typed: "---",
    makeBlock: () => {
      return { type: "divider", id: uuid() };
    },
  },
];
