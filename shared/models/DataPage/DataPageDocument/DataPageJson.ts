import { z } from "zod";
import { hasOwnProto } from "$/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
import type {
  DataPageBlock,
  DataPageCanvasItem,
  DataPageColumn,
  DataPageDocumentT,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";
import {
  NewerFieldLinkSchema,
  NewerFilterSchema,
  PictureSchema,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import type { Json } from "$/types/database.types.ts";

function _isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return (
    prototype === null ||
    (Object.getPrototypeOf(prototype) === null &&
      Object.hasOwn(prototype, "constructor") &&
      prototype.constructor?.name === "Object")
  );
}

function _isJsonArray(options: {
  value: unknown[];
  ancestors: Set<object>;
}): boolean {
  const { value, ancestors } = options;
  const hasOnlyIndexKeys = Reflect.ownKeys(value).every((key) => {
    if (key === "length") {
      return true;
    }
    if (typeof key !== "string") {
      return false;
    }
    const index = Number(key);
    return (
      Number.isInteger(index) &&
      index >= 0 &&
      index < value.length &&
      String(index) === key
    );
  });
  return (
    hasOnlyIndexKeys &&
    Array.from({ length: value.length }, (_, index) => {
      return (
        Object.hasOwn(value, index) &&
        isJsonValue({ value: value[index], ancestors })
      );
    }).every(Boolean)
  );
}

/** Checks block input once before the reader preserves unknown values. */
export function isJsonValue(options: {
  value: unknown;
  ancestors?: Set<object>;
}): boolean {
  const { value, ancestors = new Set<object>() } = options;
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value !== "object" || ancestors.has(value)) {
    return false;
  }
  if (!Array.isArray(value) && !_isPlainObject(value)) {
    return false;
  }
  ancestors.add(value);
  const valid = Array.isArray(value)
    ? _isJsonArray({ value, ancestors })
    : Reflect.ownKeys(value).every((key) => {
        if (typeof key !== "string") {
          return false;
        }
        // JSON text leaves out a key without a value, so nothing is lost.
        const field = (value as Record<string, unknown>)[key];
        return field === undefined || isJsonValue({ value: field, ancestors });
      });
  ancestors.delete(value);
  return valid;
}

function _validEntries<T extends { id: string }>(options: {
  value: unknown;
  schema: z.ZodType<T>;
}): T[] {
  const { value, schema } = options;
  const ids = new Set<string>();
  return Array.isArray(value)
    ? value.flatMap((entry) => {
        const result = schema.safeParse(entry);
        if (!result.success || ids.has(result.data.id)) {
          return [];
        }
        ids.add(result.data.id);
        return [result.data];
      })
    : [];
}

/** Retains independently readable metadata for a read-only newer page. */
export function getNewerSource(options: {
  json: Record<string, unknown>;
  version: number;
}): Record<string, unknown> {
  const { json, version } = options;
  const header = json.header;
  const headerSchema = z.object({
    title: z.string(),
    hideTitle: z.literal(true).optional().catch(undefined),
    subtitle: z.string().optional().catch(undefined),
    author: z.string().optional().catch(undefined),
    date: z.string().optional().catch(undefined),
    cover: z
      .object({ picture: PictureSchema.nullable(), alt: z.string() })
      .optional()
      .catch(undefined),
    logo: z
      .object({ picture: PictureSchema.nullable(), alt: z.string() })
      .optional()
      .catch(undefined),
  });
  return {
    ...json,
    version,
    header: headerSchema.safeParse(header).data ?? header,
    filters: _validEntries({ value: json.filters, schema: NewerFilterSchema }),
    fieldLinks: _validEntries({
      value: json.fieldLinks,
      schema: NewerFieldLinkSchema,
    }),
  };
}

/** Checks whether the page root or top-level metadata has an own __proto__. */
export function hasDisallowedRootProto(json: unknown): boolean {
  if (typeof json !== "object" || json === null) {
    return false;
  }
  const fields = json as Record<string, unknown>;
  return (
    Object.hasOwn(json, "__proto__") ||
    [fields.header, fields.style, fields.filters, fields.fieldLinks].some(
      (field) => {
        return hasOwnProto(field);
      },
    )
  );
}

/** Puts blocks back in their stored form, unknown ones as found. */
export function blocksToJson(blocks: readonly DataPageBlock[]): Json[] {
  const cellToJson = (cell: DataPageColumn | DataPageCanvasItem): Json => {
    return { ...cell, blocks: blocksToJson(cell.blocks) };
  };
  return blocks.map((block): Json => {
    switch (block.type) {
      case "unknown":
        return block.raw;
      case "container":
        return { ...block, blocks: blocksToJson(block.blocks) } as Json;
      case "row":
        return { ...block, columns: block.columns.map(cellToJson) };
      case "canvas":
        return { ...block, items: block.items.map(cellToJson) };
      default:
        return block as Json;
    }
  });
}

/** Converts a data page document to its stored JSON form. */
export function documentToJson(document: Readonly<DataPageDocumentT>): Json {
  return { ...document, blocks: blocksToJson(document.blocks) } as Json;
}

/** Returns the ids of a list of keyed items. */
export function getItemIds(items: ReadonlyArray<{ id: string }>): string[] {
  return items.map(({ id }) => {
    return id;
  });
}

/** An id that can clash with another one on the page. */
export function getOwnBlockIds(block: DataPageBlock): string[] {
  switch (block.type) {
    case "unknown": {
      const { raw } = block;
      const id =
        typeof raw === "object" && raw !== null && "id" in raw
          ? raw.id
          : undefined;
      return typeof id === "string" ? [id] : [];
    }
    case "row":
      return [block.id, ...getItemIds(block.columns)];
    case "canvas":
      return [block.id, ...getItemIds(block.items)];
    default:
      return [block.id];
  }
}

/** Returns ids that appear more than once. */
export function getRepeatedIds(ids: readonly string[]): string[] {
  const seenIds = new Set<string>();
  return ids.filter((id) => {
    const isRepeated = seenIds.has(id);
    seenIds.add(id);
    return isRepeated;
  });
}
