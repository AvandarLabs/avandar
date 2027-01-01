import { msg } from "@lingui/core/macro";
import { IconPhoto } from "@tabler/icons-react";
import { uuid } from "$/lib/uuid";
import { LayoutInsertItems } from "@/views/DataPageView/editor/InsertItems/LayoutInsertItems";
import { TextInsertItems } from "@/views/DataPageView/editor/InsertItems/TextInsertItems";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";
import type { MessageDescriptor } from "@lingui/core";

const GADGET_ITEMS: readonly InsertItem[] = GadgetViews.all
  .filter(({ canAdd }) => {
    return canAdd !== false;
  })
  .map(({ kind, label, icon, keywords, defaultSettings }) => {
    return {
      id: kind,
      group: "data",
      label,
      icon,
      keywords: keywords ?? label,
      isSuggested: true,
      makeBlock: () => {
        return { type: "gadget", id: uuid(), kind, settings: defaultSettings };
      },
    };
  });

/** The groups in the order the add menu shows them. */
const GROUPS: ReadonlyArray<InsertItem["group"]> = [
  "text",
  "data",
  "layout",
  "media",
];

const ALL_ITEMS: readonly InsertItem[] = [
  ...TextInsertItems,
  ...GADGET_ITEMS,
  ...LayoutInsertItems,
  {
    id: "picture",
    group: "media",
    label: msg`Picture`,
    icon: IconPhoto,
    keywords: msg`image photo`,
    makeBlock: () => {
      return { type: "image", id: uuid(), picture: null, alt: "" };
    },
  } satisfies InsertItem,
].toSorted((a, b) => {
  return GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group);
});

/** Turns a message into words in the reader's language. */
type Translate = (message: MessageDescriptor) => string;

/**
 * How well an item answers a search: 0 when its name starts with it, 1 when a
 * later word of its name does, 2 when one of its other words does.
 */
function _getRank(options: {
  item: InsertItem;
  query: string;
  translate: Translate;
}): number | undefined {
  const { item, query, translate } = options;
  const [label, keywords] = [item.label, item.keywords].map((message) => {
    return ` ${translate(message).toLocaleLowerCase()}`;
  });
  if (label!.startsWith(` ${query}`)) {
    return 0;
  }
  if (label!.includes(` ${query}`)) {
    return 1;
  }
  return keywords!.includes(` ${query}`) ? 2 : undefined;
}

/**
 * Everything people can add to a page, for the add menu and the buttons on an
 * empty page. To offer something new, add its item to a list above.
 */
export const InsertItems = {
  /** Every item, group by group. */
  all: ALL_ITEMS,

  /** What an empty page offers as buttons, at most six. */
  suggested: ALL_ITEMS.filter(({ isSuggested }) => {
    return isSuggested === true;
  }).slice(0, 6),

  /** The buttons of an open spot or a canvas area: text first, no layouts. */
  forSpots: ALL_ITEMS.filter(({ id, group }) => {
    return id === "text" || group === "data" || group === "media";
  }),

  /** The items that answer a search, best first. All of them without one. */
  find: (
    options: Readonly<{ query: string; translate: Translate }>,
  ): InsertItem[] => {
    const { translate } = options;
    const query = options.query.trim().toLocaleLowerCase();
    return ALL_ITEMS.flatMap((item) => {
      const rank = _getRank({ item, query, translate });
      return rank === undefined ? [] : [{ item, rank }];
    })
      .toSorted((a, b) => {
        return a.rank - b.rank;
      })
      .map(({ item }) => {
        return item;
      });
  },
};
