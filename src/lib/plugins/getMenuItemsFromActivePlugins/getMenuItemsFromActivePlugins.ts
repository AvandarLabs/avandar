import {
  evaluateWhenCondition,
  getLocalizedTextFromManifestStrings,
} from "@avandar/plugin-manifest/runtime";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { PluginIconComponent } from "@/lib/plugins/PluginIndex.types";
import type { SlotId, WhenFacts } from "@avandar/plugin-manifest/runtime";

/**
 * One plugin command ready to render in a slot, with its text already
 * localized. A slot renders it as a button or menu item and passes `plugin`
 * and `commandId` back to run it.
 */
export type PluginMenuItem = Readonly<{
  /** Unique within a slot, so it can be a React key. */
  key: string;
  plugin: ActivePlugin;
  pluginName: string;
  commandId: string;
  title: string;

  /** Undefined when the plugin's bundle has no icon of that name. */
  Icon: PluginIconComponent | undefined;
}>;

type GetItemsFromPluginOptions = {
  plugin: ActivePlugin;
  slotId: SlotId;
  facts: WhenFacts;
  locale: string;
};

function _getItemsFromPlugin(
  options: GetItemsFromPluginOptions,
): PluginMenuItem[] {
  const { plugin, slotId, facts, locale } = options;
  const { manifest, strings, icons } = plugin.manifestModule;
  const pluginName = getLocalizedTextFromManifestStrings({
    strings,
    locale,
    value: manifest.name,
  });
  return (manifest.contributes.menus[slotId] ?? []).flatMap((menuEntry) => {
    const command = manifest.contributes.commands.find((candidate) => {
      return candidate.id === menuEntry.command;
    });
    if (
      command === undefined ||
      !evaluateWhenCondition(menuEntry.when, facts)
    ) {
      return [];
    }
    return [
      {
        key: `${manifest.id}/${command.id}`,
        plugin,
        pluginName,
        commandId: command.id,
        title: getLocalizedTextFromManifestStrings({
          strings,
          locale,
          value: command.title,
        }),
        Icon: icons[command.icon],
      },
    ];
  });
}

/** Keeps the first item of each key, so a React key is never repeated. */
function _getFirstItemOfEachKey(
  items: readonly PluginMenuItem[],
): PluginMenuItem[] {
  const seenKeys = new Set<string>();
  return items.filter((item) => {
    if (seenKeys.has(item.key)) {
      return false;
    }
    seenKeys.add(item.key);
    return true;
  });
}

type GetMenuItemsFromActivePluginsOptions = {
  activePlugins: readonly ActivePlugin[];
  slotId: SlotId;
  facts: WhenFacts;
  locale: string;
};

/**
 * Gets the commands that active plugins place in a slot and whose `when`
 * condition holds for the slot's current facts. A command a manifest lists
 * more than once in a slot appears once. Lets a slot decide what to render,
 * for example the plugin buttons in the Data Explorer toolbar.
 */
export function getMenuItemsFromActivePlugins(
  options: GetMenuItemsFromActivePluginsOptions,
): PluginMenuItem[] {
  const { activePlugins, slotId, facts, locale } = options;
  return _getFirstItemOfEachKey(
    activePlugins.flatMap((plugin) => {
      return _getItemsFromPlugin({ plugin, slotId, facts, locale });
    }),
  );
}
