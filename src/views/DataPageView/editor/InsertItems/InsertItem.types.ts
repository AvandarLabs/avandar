import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { MessageDescriptor } from "@lingui/core";
import type { Icon } from "@tabler/icons-react";

/** Something people can add to a page. */
export type InsertItem = {
  id: string;
  group: "text" | "data" | "layout" | "media";
  label: MessageDescriptor;
  icon: Icon;

  /** What it is for, under its name in the add menu. */
  description?: MessageDescriptor;

  /** Other words people might look for it by, separated by spaces. */
  keywords: MessageDescriptor;

  /** What someone can type at the start of a line instead, such as `#`. */
  typed?: string;

  /** Also a button on an empty page. */
  isSuggested?: true;

  /** A new block in the page's own form. Its ids are new each time. */
  makeBlock: () => DataPageDocument.Block;
};
