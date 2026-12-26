import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import { FillDetails } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillDetails";
import { FillExampleSlot } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillExampleSlot";
import { FillKindSlot } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillKindSlot";
import css from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.module.css";
import { SuggestionSlot } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/SuggestionSlot";
import type { MappingPaneFillProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneFillProps;

/** Fill kind selector, details, live example, and suggestion actions. */
export function FillSection(props: Readonly<Props>): ReactNode {
  const mapping = CrosswalkDraft.getFill(
    props.draft,
    props.layout.id,
    props.column.id,
  );
  const fill = mapping?.fill;
  return (
    <Stack gap="md" className={css.fillSection}>
      <FillKindSlot {...props} fill={fill} />
      {fill ? (
        <>
          <FillDetails {...props} fill={fill} />
          <FillExampleSlot {...props} fill={fill} />
        </>
      ) : (
        <Text size="sm" c="dimmed">
          <Trans>Not filled yet</Trans>
        </Text>
      )}
      <SuggestionSlot {...props} status={mapping?.status} />
    </Stack>
  );
}
