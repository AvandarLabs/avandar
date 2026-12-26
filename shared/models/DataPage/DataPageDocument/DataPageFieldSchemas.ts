import { z } from "zod";
import { isSafeLinkHref } from "$/models/RichTextDocument/RichTextDocument.ts";
import type {
  DataPageFieldLink,
  DataPageFieldTarget,
  DataPageFilter,
  DataPageInline,
  DataPageList,
  DataPageMark,
  DataPagePicture,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

/** An id of a block, a filter, or a link between fields. */
export const IdSchema: z.ZodType<string> = z.string().min(1);

const MarkSchema: z.ZodType<DataPageMark> = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.enum(["bold", "italic", "underline", "strike", "code"]),
  }),
  z.strictObject({
    type: z.literal("link"),
    attrs: z.strictObject({ href: z.string().refine(isSafeLinkHref) }),
  }),
]);

/** Each kind of formatting once, because an editor holds no more than that. */
const MarksSchema = z
  .array(MarkSchema)
  .min(1)
  .refine(
    (marks) => {
      const types = marks.map(({ type }) => {
        return type;
      });
      return new Set(types).size === types.length;
    },
    { message: "The same formatting is on this text twice" },
  );

/** The text of one block: runs of text and line breaks. */
export const InlinesSchema: z.ZodType<DataPageInline[]> = z.array(
  z.discriminatedUnion("type", [
    z.strictObject({
      type: z.literal("text"),
      text: z.string().min(1),
      marks: MarksSchema.optional(),
    }),
    z.strictObject({ type: z.literal("hardBreak") }),
  ]),
);

/** A bulleted or numbered list, with any lists nested in it. */
export const ListSchema: z.ZodType<DataPageList> = z.lazy(() => {
  return z
    .strictObject({
      ordered: z.boolean(),
      start: z.int().optional(),
      items: z
        .array(
          z.strictObject({
            content: InlinesSchema,
            hint: z.string().optional(),
            lists: z.array(ListSchema).min(1).optional(),
          }),
        )
        .min(1),
    })
    .refine(
      ({ ordered, start }) => {
        return ordered || start === undefined;
      },
      { message: "Only a numbered list has a first number", path: ["start"] },
    );
});

/** Where a picture's file is. */
export const PictureSchema: z.ZodType<DataPagePicture> = z.union([
  z.strictObject({ fileId: IdSchema }),
  z.strictObject({ url: z.string().min(1) }),
]);

const DATASET_FIELD = { datasetId: IdSchema, columnName: z.string() };
const CASE_FIELD = { caseTypeId: IdSchema, fieldId: IdSchema };

const FieldTargetSchema: z.ZodType<DataPageFieldTarget> = z.union([
  z.strictObject(DATASET_FIELD),
  z.strictObject(CASE_FIELD),
]);

const FILTER_BASE = {
  id: IdSchema,
  label: z.string(),
  targets: z.array(FieldTargetSchema),
  keepOutOfLinks: z.literal(true).optional(),
};

/** A page filter, or a filter of one block. */
export const FilterSchema: z.ZodType<DataPageFilter> = z.discriminatedUnion(
  "mode",
  [
    z.strictObject({
      ...FILTER_BASE,
      mode: z.enum(["select_single", "select_multi"]),
      options: z.array(z.string()),
      defaults: z.array(z.string()),
    }),
    z.strictObject({
      ...FILTER_BASE,
      mode: z.literal("contains"),
      default: z.string(),
    }),
    z.strictObject({
      ...FILTER_BASE,
      mode: z.literal("date_range"),
      start: z.string().optional(),
      end: z.string().optional(),
    }),
  ],
);

const IGNORE_ENDING = { ignoreEnding: z.string().optional() };

/** Fields of several datasets that hold the same thing. */
export const FieldLinkSchema: z.ZodType<DataPageFieldLink> = z.strictObject({
  id: IdSchema,
  fields: z.array(
    z.union([
      z.strictObject({ ...DATASET_FIELD, ...IGNORE_ENDING }),
      z.strictObject({ ...CASE_FIELD, ...IGNORE_ENDING }),
    ]),
  ),
});
