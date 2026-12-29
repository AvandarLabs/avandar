import { propNotEq } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Combobox } from "@mantine/core";
import { MentionMenuGroupTitle } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuGroupTitle";
import classes from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList.module.css";
import { MentionMenuOption } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuOption";
import type { MentionMenuGroup } from "@/components/RichText/MentionMenu/buildMentionMenuGroups/buildMentionMenuGroups";
import type { ReactNode } from "react";

type Props = {
  listboxId: string;

  /** The groups to show, already without gadgets when the search failed. */
  groups: readonly MentionMenuGroup[];

  /** A gadget search is in flight, so the listbox is busy. */
  isSearching: boolean;

  /** Some search status shows, so an empty list does not mean no matches. */
  hasSearchStatus: boolean;
  highlightedItemId: string | undefined;

  /** Builds a row's DOM id, which the editing area points at. */
  buildOptionId: (itemId: string) => string;
};

function _findRefreshingGroupKey({
  groups,
  isSearching,
}: {
  groups: readonly MentionMenuGroup[];
  isSearching: boolean;
}): MentionMenuGroup["key"] | undefined {
  if (!isSearching) {
    return undefined;
  }
  return groups.find(propNotEq("key", "people"))?.key;
}

/**
 * The listbox of `MentionMenuList`: each titled group of rows, or a note
 * when nothing matches at all. While a gadget search is in flight the
 * listbox is busy and a small spinner sits beside the first gadget title.
 */
export function MentionMenuGroups(props: Props): ReactNode {
  const { groups, isSearching, highlightedItemId, buildOptionId } = props;
  const refreshingGroupKey = _findRefreshingGroupKey({ groups, isSearching });

  return (
    <Combobox.Options
      id={props.listboxId}
      className={classes.groups}
      aria-busy={isSearching}
    >
      {groups.length === 0 && !props.hasSearchStatus ? (
        <Combobox.Empty>
          <Trans>No matches</Trans>
        </Combobox.Empty>
      ) : null}
      {groups.map((group) => {
        return (
          <Combobox.Group
            key={group.key}
            label={
              <MentionMenuGroupTitle
                groupKey={group.key}
                isRefreshing={group.key === refreshingGroupKey}
              />
            }
          >
            {group.items.map((item) => {
              return (
                <MentionMenuOption
                  key={item.id}
                  item={item}
                  optionId={buildOptionId(item.id)}
                  isHighlighted={item.id === highlightedItemId}
                />
              );
            })}
          </Combobox.Group>
        );
      })}
    </Combobox.Options>
  );
}
