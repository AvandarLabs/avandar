import { getIssuesFromVizTypes } from "@plugin-manifest/PluginManifest/getIssuesFromVizTypes.ts";
import { getIssuesFromWhenCondition } from "@plugin-manifest/PluginManifest/getIssuesFromWhenCondition.ts";
import {
  makeComparableAiToolName,
  RESERVED_AI_TOOL_NAMES,
} from "@plugin-manifest/PluginManifest/makeComparableAiToolName.ts";
import {
  SLOT_IDS,
  SlotFactRegistry,
} from "@plugin-manifest/SlotFacts/SlotFactRegistry.ts";
import type { SlotId } from "@plugin-manifest/SlotFacts/SlotFactRegistry.ts";
import type { WhenCondition } from "@plugin-manifest/WhenCondition/WhenCondition.types.ts";
import type { z } from "zod";

type ManifestDataSlot = {
  attributes: Record<string, unknown>;
};

type ManifestForRefinement = {
  entry?: string;
  permissions: readonly string[];
  dataSlots: Record<string, ManifestDataSlot>;
  contributes: {
    commands: ReadonlyArray<{ id: string }>;
    menus: Partial<
      Record<SlotId, ReadonlyArray<{ command: string; when?: WhenCondition }>>
    >;
    vizTypes: Parameters<typeof getIssuesFromVizTypes>[0]["vizTypes"];
    aiTools: ReadonlyArray<{ name: string }>;
    content: ReadonlyArray<{ id: string }>;
  };
};

function _refineCommands({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const seenIds = new Set<string>();
  manifest.contributes.commands.forEach((command, index) => {
    if (seenIds.has(command.id)) {
      context.addIssue({
        code: "custom",
        path: ["contributes", "commands", index, "id"],
        message: `duplicate command id "${command.id}"`,
      });
    }
    seenIds.add(command.id);
  });
}

function _refineAiTools({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const seenNames = new Set<string>();
  manifest.contributes.aiTools.forEach((tool, index) => {
    const path = ["contributes", "aiTools", index, "name"];
    if (seenNames.has(tool.name)) {
      context.addIssue({
        code: "custom",
        path,
        message: `duplicate ai tool name "${tool.name}"`,
      });
    }
    seenNames.add(tool.name);
    const reservedName = RESERVED_AI_TOOL_NAMES.find((candidate) => {
      return (
        makeComparableAiToolName(candidate) ===
        makeComparableAiToolName(tool.name)
      );
    });
    if (reservedName !== undefined) {
      context.addIssue({
        code: "custom",
        path,
        message: `ai tool name "${tool.name}" is reserved for the built-in "${reservedName}" tool`,
      });
    }
  });
}

function _refineMenus({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const commandIds = new Set(
    manifest.contributes.commands.map((command) => {
      return command.id;
    }),
  );
  SLOT_IDS.forEach((slotId) => {
    const items = manifest.contributes.menus[slotId] ?? [];
    items.forEach((item, index) => {
      const path = ["contributes", "menus", slotId, index];
      if (!commandIds.has(item.command)) {
        context.addIssue({
          code: "custom",
          path: [...path, "command"],
          message: `unknown command "${item.command}"`,
        });
      }
      if (item.when !== undefined) {
        getIssuesFromWhenCondition({
          condition: item.when,
          slotFacts: SlotFactRegistry[slotId],
          path: [...path, "when"],
        }).forEach((issue) => {
          context.addIssue({
            code: "custom",
            path: [...issue.path],
            message: issue.message,
          });
        });
      }
    });
  });
}

function _refineVizTypes({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  getIssuesFromVizTypes({
    vizTypes: manifest.contributes.vizTypes,
    path: ["contributes", "vizTypes"],
  }).forEach((issue) => {
    context.addIssue({
      code: "custom",
      path: [...issue.path],
      message: issue.message,
    });
  });
}

/**
 * Rejects an attribute key that differs from an earlier one in the same slot
 * only by case, because DuckDB ignores identifier case on slot query columns.
 */
function _refineAttributeKeyCases({
  slotId,
  slot,
  context,
}: {
  slotId: string;
  slot: Readonly<ManifestDataSlot>;
  context: z.RefinementCtx;
}): void {
  const keysByLowerCase = new Map<string, string>();
  Object.keys(slot.attributes).forEach((attributeKey) => {
    const lowerCaseKey = attributeKey.toLowerCase();
    const earlierKey = keysByLowerCase.get(lowerCaseKey);
    if (earlierKey === undefined) {
      keysByLowerCase.set(lowerCaseKey, attributeKey);
      return;
    }
    context.addIssue({
      code: "custom",
      path: ["dataSlots", slotId, "attributes", attributeKey],
      message:
        `attribute key "${attributeKey}" differs from "${earlierKey}" ` +
        "only by case, and query columns ignore case",
    });
  });
}

function _refineDataSlots({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const slotEntries = Object.entries(manifest.dataSlots);
  const hasPermission = manifest.permissions.includes("data:slots");
  if (slotEntries.length > 0 && !hasPermission) {
    context.addIssue({
      code: "custom",
      path: ["dataSlots"],
      message: 'declaring data slots requires the "data:slots" permission',
    });
  }
  if (slotEntries.length === 0 && hasPermission) {
    context.addIssue({
      code: "custom",
      path: ["permissions"],
      message: '"data:slots" requires at least one entry in dataSlots',
    });
  }
  slotEntries.forEach(([slotId, slot]) => {
    if (Object.keys(slot.attributes).length === 0) {
      context.addIssue({
        code: "custom",
        path: ["dataSlots", slotId, "attributes"],
        message: "must declare at least one attribute",
      });
    }
    _refineAttributeKeyCases({ slotId, slot, context });
  });
}

function _refineContent({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const seenIds = new Set<string>();
  manifest.contributes.content.forEach((item, index) => {
    if (seenIds.has(item.id)) {
      context.addIssue({
        code: "custom",
        path: ["contributes", "content", index, "id"],
        message: `duplicate content id "${item.id}"`,
      });
    }
    seenIds.add(item.id);
  });
}

function _refineEntry({
  manifest,
  context,
}: {
  manifest: Readonly<ManifestForRefinement>;
  context: z.RefinementCtx;
}): void {
  const { commands, vizTypes, aiTools } = manifest.contributes;
  const hasCode =
    commands.length > 0 || vizTypes.length > 0 || aiTools.length > 0;
  if (hasCode && manifest.entry === undefined) {
    context.addIssue({
      code: "custom",
      path: ["entry"],
      message:
        "required when the plugin contributes commands, chart types, or AI tools",
    });
  }
}

/**
 * Runs cross-field Zod refinements for `PluginManifestSchema` (unique ids,
 * menu targets, `when` conditions, viz types, AI tool names, data slots, and
 * entry requirement).
 */
export function refinePluginManifest(
  manifest: Readonly<ManifestForRefinement>,
  context: z.RefinementCtx,
): void {
  _refineCommands({ manifest, context });
  _refineMenus({ manifest, context });
  _refineVizTypes({ manifest, context });
  _refineAiTools({ manifest, context });
  _refineDataSlots({ manifest, context });
  _refineContent({ manifest, context });
  _refineEntry({ manifest, context });
}
