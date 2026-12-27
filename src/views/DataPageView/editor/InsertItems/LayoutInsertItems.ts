import { msg } from "@lingui/core/macro";
import { IconInfoCircle } from "@tabler/icons-react";
import { uuid } from "$/lib/uuid";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";

/** What people can add to arrange other blocks with. */
export const LayoutInsertItems: readonly InsertItem[] = [
  {
    id: "callout",
    group: "layout",
    label: msg`Callout`,
    icon: IconInfoCircle,
    keywords: msg`box note info warning highlight container`,
    makeBlock: () => {
      return {
        type: "container",
        id: uuid(),
        surface: "info",
        blocks: [{ type: "paragraph", id: uuid(), content: [] }],
      };
    },
  },
];
