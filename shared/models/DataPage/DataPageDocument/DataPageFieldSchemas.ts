import { z } from "zod";
import { isSafeLinkHref } from "$/models/RichTextDocument/RichTextDocument.ts";
import type {
  DataPageFieldLink,
  DataPageFieldTarget,
  DataPageFilter,
  DataPageHeader,
  DataPageInline,
  DataPageList,
  DataPageMark,
  DataPagePicture,
  DataPageStyle,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";

/** Whether a value is a plain object literal or null-prototype record. */
export function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return (
    prototype === null ||
    (Object.getPrototypeOf(prototype) === null &&
      Object.hasOwn(prototype, "constructor") &&
      prototype.constructor?.name === "Object")
  );
}

function _omitUndefinedOwnKeys(value: unknown): unknown {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    !isPlainObject(value)
  ) {
    return value;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (
    !keys.some((key) => {
      return record[key] === undefined;
    })
  ) {
    return value;
  }
  const clean: Record<string, unknown> = {};
  keys.forEach((key) => {
    const field = record[key];
    if (field !== undefined) {
      Object.defineProperty(clean, key, {
        value: field,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  });
  return clean;
}

/** Wraps a Zod schema to omit undefined own object keys before parsing. */
export function withOmittedUndefinedKeys<TOutput>(
  schema: z.ZodType<TOutput>,
): z.ZodType<TOutput> {
  return z.preprocess(_omitUndefinedOwnKeys, schema);
}

/** An id of a block, a filter, or a link between fields. */
export const IdSchema: z.ZodType<string> = z.string().min(1);

const MarkSchema: z.ZodType<DataPageMark> = withOmittedUndefinedKeys(
  z.discriminatedUnion("type", [
    z.strictObject({
      type: z.enum(["bold", "italic", "underline", "strike", "code"]),
    }),
    z.strictObject({
      type: z.literal("link"),
      attrs: withOmittedUndefinedKeys(
        z.strictObject({ href: z.string().refine(isSafeLinkHref) }),
      ),
    }),
  ]),
);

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
  withOmittedUndefinedKeys(
    z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("text"),
        text: z.string().min(1),
        marks: MarksSchema.optional(),
      }),
      z.strictObject({ type: z.literal("hardBreak") }),
    ]),
  ),
);

/** A bulleted or numbered list, with any lists nested in it. */
export const ListSchema: z.ZodType<DataPageList> = z.lazy(() => {
  return withOmittedUndefinedKeys(
    z.strictObject({
      ordered: z.boolean(),
      start: z.int().optional(),
      items: z
        .array(
          withOmittedUndefinedKeys(
            z.strictObject({
              content: InlinesSchema,
              hint: z.string().optional(),
              lists: z.array(ListSchema).min(1).optional(),
            }),
          ),
        )
        .min(1),
    }),
  ).refine(
    ({ ordered, start }) => {
      return ordered || start === undefined;
    },
    { message: "Only a numbered list has a first number", path: ["start"] },
  );
});

const MAX_LIST_DEPTH = 100;

/** Whether a list block nests deeper than the safe recursive parsing limit. */
export function hasExcessiveListDepth(value: unknown): boolean {
  if (typeof value !== "object" || value === null || !("list" in value)) {
    return false;
  }
  const stack: Array<{ node: unknown; depth: number }> = [
    { node: value.list, depth: 0 },
  ];
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Explicit stack bounds list depth before recursive Zod parsing */
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_LIST_DEPTH) {
      return true;
    }
    if (typeof node !== "object" || node === null || !("items" in node)) {
      continue;
    }
    const { items } = node as { items: unknown };
    if (!Array.isArray(items)) {
      continue;
    }
    items.forEach((item) => {
      if (
        typeof item === "object" &&
        item !== null &&
        "lists" in item &&
        Array.isArray(item.lists)
      ) {
        item.lists.forEach((child: unknown) => {
          stack.push({ node: child, depth: depth + 1 });
        });
      }
    });
  }
  return false;
}

/** Where a picture's file is. */
export const PictureSchema: z.ZodType<DataPagePicture> =
  withOmittedUndefinedKeys(
    z.union([
      z.strictObject({ fileId: IdSchema }),
      z.strictObject({ url: z.string().min(1) }),
    ]),
  );

const DATASET_FIELD = { datasetId: IdSchema, columnName: z.string() };
const CASE_FIELD = { caseTypeId: IdSchema, fieldId: IdSchema };

type ObjectFactory = typeof z.object | typeof z.strictObject;

function _createFieldTargetSchema(
  createObject: ObjectFactory,
): z.ZodType<DataPageFieldTarget> {
  return withOmittedUndefinedKeys(
    z.union([createObject(DATASET_FIELD), createObject(CASE_FIELD)]),
  );
}

function _createFilterSchema(
  createObject: ObjectFactory,
): z.ZodType<DataPageFilter> {
  const base = {
    id: IdSchema,
    label: z.string(),
    targets: z.array(_createFieldTargetSchema(createObject)),
    keepOutOfLinks: z.literal(true).optional(),
  };
  return withOmittedUndefinedKeys(
    z.discriminatedUnion("mode", [
      createObject({
        ...base,
        mode: z.enum(["select_single", "select_multi"]),
        options: z.array(z.string()),
        defaults: z.array(z.string()),
      }),
      createObject({
        ...base,
        mode: z.literal("contains"),
        default: z.string(),
      }),
      createObject({
        ...base,
        mode: z.literal("date_range"),
        start: z.string().optional(),
        end: z.string().optional(),
      }),
    ]),
  );
}

function _createFieldLinkSchema(
  createObject: ObjectFactory,
): z.ZodType<DataPageFieldLink> {
  const ignoreEnding = { ignoreEnding: z.string().optional() };
  return withOmittedUndefinedKeys(
    createObject({
      id: IdSchema,
      fields: z.array(
        withOmittedUndefinedKeys(
          z.union([
            createObject({ ...DATASET_FIELD, ...ignoreEnding }),
            createObject({ ...CASE_FIELD, ...ignoreEnding }),
          ]),
        ),
      ),
    }),
  );
}

/** A page filter, or a filter of one block. */
export const FilterSchema = _createFilterSchema(z.strictObject);
/** A filter read from a newer page, with unknown fields removed. */
export const NewerFilterSchema = _createFilterSchema(z.object);
/** Fields of several datasets that hold the same thing. */
export const FieldLinkSchema = _createFieldLinkSchema(z.strictObject);
/** A field link read from a newer page, with unknown fields removed. */
export const NewerFieldLinkSchema = _createFieldLinkSchema(z.object);

/** Builds the page header schema using the given object factory. */
export function createHeaderSchema(
  createObject: ObjectFactory,
): z.ZodType<DataPageHeader> {
  const headerPicture = withOmittedUndefinedKeys(
    createObject({
      picture: PictureSchema.nullable(),
      alt: z.string(),
    }),
  ).optional();
  return withOmittedUndefinedKeys(
    createObject({
      title: z.string(),
      hideTitle: z.literal(true).optional(),
      subtitle: z.string().optional(),
      author: z.string().optional(),
      date: z.string().optional(),
      cover: headerPicture,
      logo: headerPicture,
    }),
  );
}

/** Builds the page style schema using the given object factory. */
export function createStyleSchema(
  createObject: ObjectFactory,
): z.ZodType<DataPageStyle> {
  return withOmittedUndefinedKeys(
    createObject({
      width: z.enum(["narrow", "standard", "full"]),
      theme: z.enum([
        "default",
        "ocean",
        "forest",
        "rose",
        "amber",
        "graphite",
      ]),
      typography: z.enum(["system", "serif", "mono"]),
    }),
  );
}
