import { z } from "zod";

/** Maximum addressable top-level dashboard items sent per chat turn. */
export const MAX_DASHBOARD_INVENTORY_ITEMS = 24;

/** Closed allowlist of structural block kinds exposed to chat models. */
export const DASHBOARD_INVENTORY_KINDS = [
  "heading",
  "paragraph",
  "quote",
  "divider",
  "figure",
  "callout",
  "list",
  "code",
  "embed",
  "table",
  "chart",
  "filter",
  "map",
  "layout",
  "card",
  "other",
] as const;

/** Structural block kind in a dashboard inventory. */
export type DashboardInventoryBlockKind =
  (typeof DASHBOARD_INVENTORY_KINDS)[number];

/** Closed allowlist of short structural labels exposed to chat models. */
export const DASHBOARD_INVENTORY_LABELS = [
  "heading",
  "paragraph",
  "quote",
  "divider",
  "figure",
  "callout",
  "list",
  "code",
  "embed",
  "table",
  "bar chart",
  "line chart",
  "area chart",
  "scatter chart",
  "pie chart",
  "chart",
  "filter",
  "map",
  "section",
  "grid",
  "columns",
  "sidebar layout",
  "card",
  "block",
] as const;

/** Short structural label in a dashboard inventory. */
export type DashboardInventoryBlockLabel =
  (typeof DASHBOARD_INVENTORY_LABELS)[number];

/** UTF-16 character span inside the user's current outgoing question. */
export type DashboardInventoryMatch = {
  readonly start: number;
  readonly end: number;
};

/** One addressable top-level item in a dashboard structural inventory. */
export type DashboardInventoryItem = {
  readonly id: string;
  readonly ordinal: number;
  readonly kind: DashboardInventoryBlockKind;
  readonly label: DashboardInventoryBlockLabel;
  readonly match?: DashboardInventoryMatch;
  readonly ambiguous?: boolean;
};

/** Bounded structural summary of a dashboard's top-level content. */
export type DashboardInventory = {
  readonly items: readonly DashboardInventoryItem[];
  readonly omitted: number;
};

const BLOCK_TOKEN_PATTERN = /^b[1-9][0-9]*$/;

const DashboardInventoryMatchSchema = z
  .object({
    start: z.number().int().min(0).safe(),
    end: z.number().int().positive().safe(),
  })
  .strict()
  .refine(
    (match) => {
      return match.start < match.end;
    },
    { message: "match.start must be less than match.end" },
  );

const DashboardInventoryItemSchema = z
  .object({
    id: z
      .string()
      .regex(BLOCK_TOKEN_PATTERN)
      .refine((token) => {
        return Number.isSafeInteger(Number(token.slice(1)));
      }),
    ordinal: z.number().int().positive().safe(),
    kind: z.enum(DASHBOARD_INVENTORY_KINDS),
    label: z.enum(DASHBOARD_INVENTORY_LABELS),
    match: DashboardInventoryMatchSchema.optional(),
    ambiguous: z.boolean().optional(),
  })
  .strict();

/**
 * Strict Zod schema for validating a bounded dashboard structural inventory
 * received from a client or assembled for model context.
 */
export const DashboardInventorySchema: z.ZodType<DashboardInventory> = z
  .object({
    items: z
      .array(DashboardInventoryItemSchema)
      .max(MAX_DASHBOARD_INVENTORY_ITEMS),
    omitted: z.number().int().min(0).safe(),
  })
  .strict()
  .superRefine((inventory, ctx) => {
    const seenIds = new Set<string>();
    let previousOrdinal = 0;
    inventory.items.forEach((item, index) => {
      if (seenIds.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate inventory item id: ${item.id}`,
          path: ["items", index, "id"],
        });
      }
      seenIds.add(item.id);
      if (item.ordinal <= previousOrdinal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Inventory ordinals must be strictly increasing",
          path: ["items", index, "ordinal"],
        });
      }
      previousOrdinal = item.ordinal;
    });
  });

/**
 * Checks whether every match span in a validated dashboard inventory fits
 * within the UTF-16 bounds of the user's current outgoing question.
 *
 * Use at request validation boundaries such as the hosted chat endpoint.
 */
export function isDashboardInventoryValidForQuestion(options: {
  inventory: DashboardInventory;
  question: string;
}): boolean {
  const { inventory, question } = options;
  return inventory.items.every((item) => {
    if (!item.match) {
      return true;
    }
    return item.match.start >= 0 && item.match.end <= question.length;
  });
}
