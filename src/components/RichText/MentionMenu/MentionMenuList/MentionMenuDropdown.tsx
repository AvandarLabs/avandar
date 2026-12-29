import { Combobox } from "@mantine/core";
import { MentionMenuFooter } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuFooter";
import { MentionMenuGroups } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuGroups";
import classes from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList.module.css";
import { MentionMenuSearchStatus } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuSearchStatus";
import type {
  MentionMenuGroup,
  MentionMenuItem,
} from "@/components/RichText/MentionMenu/buildMentionMenuGroups/buildMentionMenuGroups";
import type { MentionMenuVariant } from "@/components/RichText/MentionMenu/MentionMenuList/MentionMenuList";
import type { ReactNode } from "react";
import { propNotEq } from "@avandar/utils";

type Props = {
  listboxId: string;
  visibleGroups: readonly MentionMenuGroup[];
  isSearching: boolean;
  searchFailed: boolean;
  highlightedItem: MentionMenuItem | undefined;
  buildOptionId: (itemId: string) => string;
  variant?: MentionMenuVariant;
};

/** Dropdown contents for `MentionMenuList`: status row, groups, and footer. */
export function MentionMenuDropdown(props: Readonly<Props>): ReactNode {
  const { visibleGroups, highlightedItem } = props;
  const hasGadgetGroups = visibleGroups.some(propNotEq("key", "people"));

  return (
    <Combobox.Dropdown className={classes.dropdown}>
      <MentionMenuSearchStatus
        isSearching={props.isSearching}
        searchFailed={props.searchFailed}
        hasGadgetGroups={hasGadgetGroups}
      />
      <MentionMenuGroups
        listboxId={props.listboxId}
        groups={visibleGroups}
        isSearching={props.isSearching}
        hasSearchStatus={props.isSearching || props.searchFailed}
        highlightedItemId={highlightedItem?.id}
        buildOptionId={props.buildOptionId}
      />
      {highlightedItem?.kind === "gadget" ? (
        <MentionMenuFooter
          result={highlightedItem.result}
          variant={props.variant}
        />
      ) : null}
    </Combobox.Dropdown>
  );
}
