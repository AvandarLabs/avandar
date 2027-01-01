import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { isGadgetReadable } from "@/views/DataPageView/gadgets/isGadgetReadable";
import { DataPageTemplates } from "./DataPageTemplates";
/** Checks the starting structure and stored content of each page template. */
import type { MessageDescriptor } from "@lingui/core";

const translate = (message: MessageDescriptor): string => {
  return message.message ?? message.id;
};
const SHAPES = {
  blank: { width: "standard", header: ["title"], blocks: ["paragraph"] },
  dashboard: {
    width: "full",
    header: ["title"],
    blocks: ["row", "row", "row"],
  },
  article: {
    width: "narrow",
    header: ["title", "subtitle", "author", "date", "cover"],
    blocks: [
      "paragraph",
      "paragraph",
      "gadget",
      "paragraph",
      "heading",
      "paragraph",
      "image",
      "paragraph",
    ],
  },
  wrapup: {
    width: "standard",
    header: ["title", "subtitle", "cover"],
    blocks: [
      "paragraph",
      "row",
      "heading",
      "gadget",
      "paragraph",
      "heading",
      "row",
      "heading",
      "paragraph",
    ],
  },
  donor_report: {
    width: "standard",
    header: ["title", "subtitle", "author", "date", "logo"],
    blocks: [
      "paragraph",
      "heading",
      "row",
      "paragraph",
      "row",
      "heading",
      "row",
      "heading",
      "list",
      "heading",
      "paragraph",
      "paragraph",
    ],
  },
} as const;

describe.each(DataPageTemplates)(
  "the $type template",
  ({ type, makeDocument }) => {
    const document = makeDocument(translate);
    it("has the width, header and blocks of the design", () => {
      expect(document.style.width).toBe(SHAPES[type].width);
      expect(Object.keys(document.header).sort()).toEqual(
        [...SHAPES[type].header].sort(),
      );
      expect(
        document.blocks.map((block) => {
          return block.type;
        }),
      ).toEqual(SHAPES[type].blocks);
    });
    it("can be stored and opens the same", () => {
      expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
      expect(
        DataPageDocument.fromJson(DataPageDocument.toJson(document), {
          isGadgetReadable,
        }),
      ).toEqual({ status: "ready", document });
    });
    it("holds no sample text", () => {
      DataPageDocument.getBlocks(document).forEach((block) => {
        if (block.type === "paragraph" || block.type === "quote") {
          expect(block.content).toEqual([]);
          if (type !== "blank") {
            expect(block.hint).toBeTruthy();
          } else {
            expect(block.hint).toBeUndefined();
          }
        }
        if (block.type === "list") {
          block.list.items.forEach((item) => {
            expect(item.content).toEqual([]);
            expect(item.hint).toBeTruthy();
          });
        }
      });
    });
    it("gives every block and column a new id each time", () => {
      const ids = DataPageDocument.getIds(document);
      const nextIds = DataPageDocument.getIds(makeDocument(translate));
      expect(new Set(ids).size).toBe(ids.length);
      expect(nextIds).toHaveLength(ids.length);
      expect(
        nextIds.every((id) => {
          return !ids.includes(id);
        }),
      ).toBe(true);
    });
    it("translates all headings and hints before storing them", () => {
      const translated = makeDocument((message) => {
        return `translated: ${translate(message)}`;
      });
      DataPageDocument.getBlocks(translated).forEach((block) => {
        if (block.type === "heading") {
          if (block.hint) {
            expect(block.hint).toMatch(/^translated: /);
          } else {
            expect(block.content).toEqual([
              expect.objectContaining({
                type: "text",
                text: expect.stringMatching(/^translated: /),
              }),
            ]);
          }
        }
        if (
          (block.type === "paragraph" || block.type === "quote") &&
          block.hint
        ) {
          expect(block.hint).toMatch(/^translated: /);
        }
        if (block.type === "list") {
          block.list.items.forEach((item) => {
            expect(item.hint).toMatch(/^translated: /);
          });
        }
      });
    });
  },
);

it("puts only default settings into each gadget", () => {
  DataPageTemplates.forEach(({ makeDocument }) => {
    DataPageDocument.getGadgetBlocks(makeDocument(translate)).forEach(
      (gadget) => {
        expect(gadget.settings).toEqual(
          GadgetViews.get(gadget.kind)?.defaultSettings,
        );
      },
    );
  });
});

it("ends the dashboard with two charts", () => {
  const dashboard = DataPageTemplates.find(({ type }) => {
    return type === "dashboard";
  })?.makeDocument(translate);
  expect(dashboard?.blocks.at(-1)).toMatchObject({
    type: "row",
    columns: [
      { blocks: [{ type: "gadget", kind: "chart", height: 280 }] },
      { blocks: [{ type: "gadget", kind: "chart", height: 280 }] },
    ],
  });
});

it("makes independent documents and default settings", () => {
  DataPageTemplates.forEach(({ makeDocument }) => {
    const first = makeDocument(translate);
    const second = makeDocument(translate);
    expect(first).not.toBe(second);
    expect(first.header).not.toBe(second.header);
    expect(first.blocks).not.toBe(second.blocks);
    const firstGadgets = DataPageDocument.getGadgetBlocks(first);
    const secondGadgets = DataPageDocument.getGadgetBlocks(second);
    firstGadgets.forEach((gadget, index) => {
      expect(gadget.settings).not.toBe(secondGadgets[index]?.settings);
      expect(gadget.settings).not.toBe(
        GadgetViews.get(gadget.kind)?.defaultSettings,
      );
    });
    if (first.header.cover && second.header.cover) {
      expect(first.header.cover).not.toBe(second.header.cover);
    }
    if (first.header.logo && second.header.logo) {
      expect(first.header.logo).not.toBe(second.header.logo);
    }
  });
});

it("uses the intended placeholder and heading copy", () => {
  const copy = Object.fromEntries(
    DataPageTemplates.map(({ type, makeDocument }) => {
      const blocks = DataPageDocument.getBlocks(makeDocument(translate));
      return [
        type,
        blocks.flatMap((block) => {
          if (block.type === "heading") {
            return block.hint
              ? [block.hint]
              : block.content.flatMap((part) => {
                  return part.type === "text" ? [part.text] : [];
                });
          }
          if (block.type === "paragraph" || block.type === "quote") {
            return block.hint ? [block.hint] : [];
          }
          if (block.type === "list") {
            return block.list.items.map((item) => {
              return item.hint;
            });
          }
          return [];
        }),
      ];
    }),
  );
  expect(copy).toEqual({
    blank: [],
    dashboard: [],
    article: [
      "Start with the one thing readers should remember.",
      "Say why it matters, and to whom.",
      "Say what the chart shows, in words.",
      "A heading for the next part",
      "Tell the rest of the story.",
      "End with what you want readers to do.",
    ],
    wrapup: [
      "What kind of year was it? Two or three sentences.",
      "The year, month by month",
      "Say what happened in the busiest month.",
      "Three moments",
      "What happened",
      "When and where, and why it mattered.",
      "What happened",
      "When and where, and why it mattered.",
      "What happened",
      "When and where, and why it mattered.",
      "Thank you",
      "Thank the people who made it possible.",
    ],
    donor_report: [
      "Thank them, and say in one sentence what their gift did.",
      "What your gift did",
      "Say what changed for the people behind these numbers.",
      "One story",
      "One sentence in their own words, if they agree to share it.",
      "Who they are, and what changed for them.",
      "How the money was spent",
      "What you paid for, and how much",
      "What you paid for, and how much",
      "What you paid for, and how much",
      "What comes next",
      "What you will do next, and when they will hear from you.",
      "Who to write to with questions.",
    ],
  });
});
