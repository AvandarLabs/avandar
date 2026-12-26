import { z } from "zod";
import {
  isPlainObject,
  NewerFieldLinkSchema,
  NewerFilterSchema,
  PictureSchema,
} from "$/models/DataPage/DataPageDocument/DataPageFieldSchemas.ts";
import type {
  DataPageBlock,
  DataPageCanvasItem,
  DataPageColumn,
  DataPageDocumentT,
} from "$/models/DataPage/DataPageDocument/DataPageDocument.types.ts";
import type { Json } from "$/types/database.types.ts";

type JsonCheckFrame =
  | { kind: "enter"; value: unknown }
  | { kind: "exit"; value: object };

function _hasOnlyDenseIndexKeys(value: readonly unknown[]): boolean {
  const ownKeys = Reflect.ownKeys(value);
  if (ownKeys.length !== value.length + 1) {
    return false;
  }
  return ownKeys.every((key) => {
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
}

function _pushContainerChildren(options: {
  value: object;
  stack: JsonCheckFrame[];
}): boolean {
  const { value, stack } = options;
  if (Array.isArray(value)) {
    if (!_hasOnlyDenseIndexKeys(value)) {
      return false;
    }
    value.forEach((item) => {
      stack.push({ kind: "enter", value: item });
    });
    return true;
  }
  if (!isPlainObject(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return Reflect.ownKeys(value).every((key) => {
    if (typeof key !== "string") {
      return false;
    }
    // JSON text leaves out a key without a value, so nothing is lost.
    const field = record[key];
    if (field !== undefined) {
      stack.push({ kind: "enter", value: field });
    }
    return true;
  });
}

/** Checks block input once before the reader preserves unknown values. */
export function isJsonValue(value: unknown): boolean {
  const ancestors = new Set<object>();
  const stack: JsonCheckFrame[] = [{ kind: "enter", value }];
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Explicit stack avoids call-stack overflow on deeply nested input */
  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (frame.kind === "exit") {
      ancestors.delete(frame.value);
      continue;
    }
    const current = frame.value;
    if (
      current === null ||
      typeof current === "string" ||
      typeof current === "boolean"
    ) {
      continue;
    }
    if (typeof current === "number") {
      if (!Number.isFinite(current)) {
        return false;
      }
      continue;
    }
    if (typeof current !== "object" || ancestors.has(current)) {
      return false;
    }
    ancestors.add(current);
    stack.push({ kind: "exit", value: current });
    if (!_pushContainerChildren({ value: current, stack })) {
      return false;
    }
  }
  return true;
}

/** Finds a structural key that strict Zod objects do not report. */
export function hasOwnProto(value: unknown): boolean {
  const seen = new Set<object>();
  const stack: unknown[] = [value];
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Explicit stack avoids call-stack overflow on deeply nested input */
  while (stack.length > 0) {
    const current = stack.pop();
    if (typeof current !== "object" || current === null || seen.has(current)) {
      continue;
    }
    seen.add(current);
    if (Object.hasOwn(current, "__proto__")) {
      return true;
    }
    Object.values(current).forEach((child) => {
      if (typeof child === "object" && child !== null) {
        stack.push(child);
      }
    });
  }
  return false;
}

/** Checks a block without inspecting child blocks or opaque gadget settings. */
export function hasBlockProto(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (Object.hasOwn(value, "__proto__")) {
    return true;
  }
  const record = value as Record<string, unknown>;
  return Object.entries(record).some(([key, part]) => {
    if (record.type === "gadget" && key === "settings") {
      return false;
    }
    if (record.type === "container" && key === "blocks") {
      return false;
    }
    if (
      (record.type === "row" && key === "columns") ||
      (record.type === "canvas" && key === "items")
    ) {
      return (
        Array.isArray(part) &&
        part.some((cell) => {
          if (typeof cell !== "object" || cell === null) {
            return false;
          }
          return (
            Object.hasOwn(cell, "__proto__") ||
            Object.entries(cell).some(([cellKey, cellPart]) => {
              return cellKey !== "blocks" && hasOwnProto(cellPart);
            })
          );
        })
      );
    }
    return hasOwnProto(part);
  });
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
