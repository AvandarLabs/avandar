import { msg } from "@lingui/core/macro";
import { IconAlertTriangle, IconInfoCircle } from "@tabler/icons-react";
import { uuid } from "$/lib/uuid";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";

/** What people can add to arrange other blocks with. */
export const LayoutInsertItems: readonly InsertItem[] = [
  {
    id: "callout",
    group: "layout",
    label: msg`Callout`,
    icon: IconInfoCircle,
    keywords: msg`box note info highlight container`,
    makeBlock: () => {
      return {
        type: "container",
        id: uuid(),
        surface: "info",
        blocks: [{ type: "paragraph", id: uuid(), content: [] }],
      };
    },
  },
  {
    id: "warning",
    group: "layout",
    label: msg`Warning`,
    icon: IconAlertTriangle,
    keywords: msg`alert caution callout box note`,
    makeBlock: () => {
      return {
        type: "container",
        id: uuid(),
        surface: "warning",
        blocks: [{ type: "paragraph", id: uuid(), content: [] }],
      };
    },
  },
];
