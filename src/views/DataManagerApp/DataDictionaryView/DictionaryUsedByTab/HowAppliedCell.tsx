import { useLingui } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import {
  IconArrowMerge,
  IconLink,
  IconReplace,
  IconTag,
} from "@tabler/icons-react";
import type { DictionaryUsageHow } from "@/views/DataManagerApp/DataDictionaryView/useDictionaryUsage/useDictionaryUsage";
import type { ReactNode } from "react";

type Props = {
  howApplied: DictionaryUsageHow;
  /** The crosswalk that combined the dataset, for a crosswalk row. */
  crosswalkName: string | undefined;
};

const ICON_BY_HOW = {
  reference: IconTag,
  linked: IconLink,
  changed: IconReplace,
  crosswalk: IconArrowMerge,
} as const satisfies Record<DictionaryUsageHow, unknown>;

function useHowAppliedCopy({
  howApplied,
  crosswalkName,
}: Readonly<{
  howApplied: DictionaryUsageHow;
  crosswalkName: string | undefined;
}>): { badgeLabel: string; note: string } {
  const { t } = useLingui();
  switch (howApplied) {
    case "reference":
      return {
        badgeLabel: t`Reference`,
        note: t`data unchanged, always current`,
      };
    case "linked":
      return {
        badgeLabel: t`Linked`,
        note: t`updates when this dictionary changes`,
      };
    case "changed":
      return {
        badgeLabel: t`Changed the data`,
        note: t`keeps the version it was given`,
      };
    case "crosswalk":
      return {
        badgeLabel: t`Crosswalk`,
        note: t`Through ${crosswalkName}`,
      };
  }
}

/**
 * The Used by tab's "How it was applied" cell: a badge, then what it
 * means for the dataset's values, or which crosswalk combined it.
 */
export function HowAppliedCell({
  howApplied,
  crosswalkName,
}: Readonly<Props>): ReactNode {
  const Icon = ICON_BY_HOW[howApplied];
  const { badgeLabel, note } = useHowAppliedCopy({ howApplied, crosswalkName });

  return (
    <Group gap="xs" wrap="nowrap">
      <Badge
        size="sm"
        variant="light"
        color="neutral"
        tt="none"
        flex="none"
        leftSection={<Icon size={12} aria-hidden />}
      >
        {badgeLabel}
      </Badge>
      <Text size="xs" c="dimmed">
        {note}
      </Text>
    </Group>
  );
}
