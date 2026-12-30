import { prop } from "@avandar/utils";
import { match, P } from "ts-pattern";
import { z } from "zod";
import { DATA_PAGE_LEAF_BLOCK_TYPES } from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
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

const ROOT_PROTO_FIELDS = new Set(["header", "style", "filters", "fieldLinks"]);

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
  return Reflect.ownKeys(value).every((key) => {
    if (typeof key !== "string") {
      return false;
    }
    // JSON text leaves out a key without a value, so nothing is lost.
    const field = value[key];
    if (field !== undefined) {
      stack.push({ kind: "enter", value: field });
    }
    return true;
  });
}

function _isJsonValue(value: unknown): boolean {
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

function _hasOwnProto(value: unknown): boolean {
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

function _hasBlockProto(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (Object.hasOwn(value, "__proto__")) {
    return true;
  }
  const blockType = "type" in value ? value.type : undefined;
  return Object.entries(value).some(([key, part]) => {
    if (blockType === "gadget" && key === "settings") {
      return false;
    }
    if (blockType === "container" && key === "blocks") {
      return false;
    }
    if (
      (blockType === "row" && key === "columns") ||
      (blockType === "canvas" && key === "items")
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
              return cellKey !== "blocks" && _hasOwnProto(cellPart);
            })
          );
        })
      );
    }
    return _hasOwnProto(part);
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

function _getNewerSourceFromJson(options: {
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

function _hasDisallowedRootProto(json: unknown): boolean {
  if (typeof json !== "object" || json === null) {
    return false;
  }
  return (
    Object.hasOwn(json, "__proto__") ||
    Object.entries(json).some(([key, field]) => {
      return ROOT_PROTO_FIELDS.has(key) && _hasOwnProto(field);
    })
  );
}

function _makeJsonFromBlocks(blocks: readonly DataPageBlock[]): Json[] {
  const cellToJson = (cell: DataPageColumn | DataPageCanvasItem): Json => {
    return { ...cell, blocks: _makeJsonFromBlocks(cell.blocks) };
  };
  return blocks.map((block): Json => {
    return match(block)
      .with({ type: "unknown" }, ({ raw }) => {
        return raw;
      })
      .with({ type: "container" }, (container) => {
        return {
          ...container,
          blocks: _makeJsonFromBlocks(container.blocks),
        } as Json;
      })
      .with({ type: "row" }, (row) => {
        return { ...row, columns: row.columns.map(cellToJson) };
      })
      .with({ type: "canvas" }, (canvas) => {
        return { ...canvas, items: canvas.items.map(cellToJson) };
      })
      .with({ type: P.union(...DATA_PAGE_LEAF_BLOCK_TYPES) }, (leaf) => {
        return leaf as Json;
      })
      .exhaustive();
  });
}

function _getIdsFromItems(items: ReadonlyArray<{ id: string }>): string[] {
  return items.map(prop("id"));
}

function _getOwnBlockIds(block: DataPageBlock): string[] {
  return match(block)
    .with({ type: "unknown" }, ({ raw }) => {
      const id =
        typeof raw === "object" && raw !== null && "id" in raw
          ? raw.id
          : undefined;
      return typeof id === "string" ? [id] : [];
    })
    .with({ type: "row" }, (row) => {
      return [row.id, ..._getIdsFromItems(row.columns)];
    })
    .with({ type: "canvas" }, (canvas) => {
      return [canvas.id, ..._getIdsFromItems(canvas.items)];
    })
    .with(
      { type: P.union(...DATA_PAGE_LEAF_BLOCK_TYPES, "container") },
      (single) => {
        return [single.id];
      },
    )
    .exhaustive();
}

/**
 * JSON boundary checks, prototype guards, and ID helpers used by
 * `DataPageDocument`, `DataPageBlockSchema`, and `DataPageTree`.
 */
export const DataPageJson = {
  /** Checks block input once before the reader preserves unknown values. */
  isJsonValue: _isJsonValue,

  /**
   * Checks a block without inspecting child blocks or opaque gadget settings.
   */
  hasBlockProto: _hasBlockProto,

  /** Retains independently readable metadata for a read-only newer page. */
  getNewerSourceFromJson: _getNewerSourceFromJson,

  /**
   * Checks whether the page root or top-level metadata has an own __proto__.
   */
  hasDisallowedRootProto: _hasDisallowedRootProto,

  /** Puts blocks back in their stored form, unknown ones as found. */
  makeJsonFromBlocks: _makeJsonFromBlocks,

  /** Converts a data page document to its stored JSON form. */
  makeJsonFromDocument: (document: Readonly<DataPageDocumentT>): Json => {
    return {
      ...document,
      blocks: _makeJsonFromBlocks(document.blocks),
    } as Json;
  },

  /** Returns the ids of a list of keyed items. */
  getIdsFromItems: _getIdsFromItems,

  /** Returns every id on a block that can clash with another on the page. */
  getOwnBlockIds: _getOwnBlockIds,

  /** Returns ids that appear more than once in the list. */
  getRepeatedIds: (ids: readonly string[]): string[] => {
    const seenIds = new Set<string>();
    return ids.filter((id) => {
      const isRepeated = seenIds.has(id);
      seenIds.add(id);
      return isRepeated;
    });
  },
};
