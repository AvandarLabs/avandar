import { msg } from "@lingui/core/macro";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { templateBlocks } from "../templateBlocks";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { MessageDescriptor } from "@lingui/core";

/** A page type and the starter document it offers in the chooser. */
export type DataPageTemplate = {
  type: DataPageType;
  description: MessageDescriptor;
  makeDocument: (
    translate: (message: MessageDescriptor) => string,
  ) => DataPageDocument.T;
};

const { spot, heading, headingSpot, picture, gadget, row } = templateBlocks;
const EMPTY_PICTURE = { picture: null, alt: "" } as const;

function _numbers(count: 3 | 4): DataPageDocument.RowBlock {
  return row(
    Array.from({ length: count }, () => {
      return { parts: 12 / count, blocks: [gadget("number")] };
    }),
  );
}

function _makePage(options: {
  width: DataPageDocument.Style["width"];
  header?: Omit<DataPageDocument.Header, "title">;
  blocks: DataPageDocument.Block[];
}): DataPageDocument.T {
  const page = DataPageDocument.makeEmpty();
  return {
    ...page,
    header: { title: "", ...structuredClone(options.header) },
    style: { ...page.style, width: options.width },
    blocks: options.blocks,
  };
}

function _donorStory(
  translate: Parameters<DataPageTemplate["makeDocument"]>[0],
): DataPageDocument.RowBlock {
  return row([
    { parts: 4, blocks: [picture()] },
    {
      parts: 8,
      blocks: [
        {
          type: "quote",
          id: uuid(),
          content: [],
          hint: translate(
            msg`One sentence in their own words, if they agree to share it.`,
          ),
        },
        spot(translate(msg`Who they are, and what changed for them.`)),
      ],
    },
  ]);
}

/** The starting templates shown in the blank page chooser. */
export const DataPageTemplates: readonly DataPageTemplate[] = [
  {
    type: "blank",
    description: msg`Just start typing`,
    makeDocument: () => {
      return DataPageDocument.makeEmpty();
    },
  },
  {
    type: "dashboard",
    description: msg`Numbers and charts`,
    makeDocument: () => {
      return _makePage({
        width: "full",
        blocks: [
          _numbers(4),
          row([
            { parts: 8, blocks: [gadget("chart", { height: 340 })] },
            { parts: 4, blocks: [gadget("map", { height: 340 })] },
          ]),
          row([
            { parts: 6, blocks: [gadget("chart", { height: 280 })] },
            { parts: 6, blocks: [gadget("chart", { height: 280 })] },
          ]),
        ],
      });
    },
  },
  {
    type: "article",
    description: msg`Mostly words`,
    makeDocument: (translate) => {
      return _makePage({
        width: "narrow",
        header: { subtitle: "", author: "", date: "", cover: EMPTY_PICTURE },
        blocks: [
          spot(
            translate(msg`Start with the one thing readers should remember.`),
          ),
          spot(translate(msg`Say why it matters, and to whom.`)),
          gadget("chart", { height: 340, wide: true }),
          spot(translate(msg`Say what the chart shows, in words.`)),
          headingSpot(translate(msg`A heading for the next part`)),
          spot(translate(msg`Tell the rest of the story.`)),
          picture(),
          spot(translate(msg`End with what you want readers to do.`)),
        ],
      });
    },
  },
  {
    type: "wrapup",
    description: msg`Numbers and pictures`,
    makeDocument: (translate) => {
      return _makePage({
        width: "standard",
        header: { subtitle: "", cover: EMPTY_PICTURE },
        blocks: [
          spot(
            translate(msg`What kind of year was it? Two or three sentences.`),
          ),
          _numbers(4),
          heading(translate(msg`The year, month by month`)),
          gadget("chart", { height: 300 }),
          spot(translate(msg`Say what happened in the busiest month.`)),
          heading(translate(msg`Three moments`)),
          row(
            Array.from({ length: 3 }, () => {
              return {
                parts: 4,
                blocks: [
                  picture(),
                  headingSpot(translate(msg`What happened`), 3),
                  spot(translate(msg`When and where, and why it mattered.`)),
                ],
              };
            }),
          ),
          heading(translate(msg`Thank you`)),
          spot(translate(msg`Thank the people who made it possible.`)),
        ],
      });
    },
  },
  {
    type: "donor_report",
    description: msg`What a gift did`,
    makeDocument: (translate) => {
      const expense = translate(msg`What you paid for, and how much`);
      return _makePage({
        width: "standard",
        header: { subtitle: "", author: "", date: "", logo: EMPTY_PICTURE },
        blocks: [
          spot(
            translate(
              msg`Thank them, and say in one sentence what their gift did.`,
            ),
          ),
          heading(translate(msg`What your gift did`)),
          _numbers(3),
          spot(
            translate(
              msg`Say what changed for the people behind these numbers.`,
            ),
          ),
          row([
            { parts: 6, blocks: [gadget("chart", { height: 300 })] },
            { parts: 6, blocks: [gadget("map", { height: 300 })] },
          ]),
          heading(translate(msg`One story`)),
          _donorStory(translate),
          heading(translate(msg`How the money was spent`)),
          {
            type: "list",
            id: uuid(),
            list: {
              ordered: false,
              items: Array.from({ length: 3 }, () => {
                return { content: [], hint: expense };
              }),
            },
          },
          heading(translate(msg`What comes next`)),
          spot(
            translate(
              msg`What you will do next, and when they will hear from you.`,
            ),
          ),
          spot(translate(msg`Who to write to with questions.`)),
        ],
      });
    },
  },
];
