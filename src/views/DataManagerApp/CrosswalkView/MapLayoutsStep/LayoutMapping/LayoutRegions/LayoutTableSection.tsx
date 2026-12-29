import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { getLayoutLabel } from "@/views/DataManagerApp/CrosswalkView/layoutLabel/getLayoutLabel";
import { useLayoutNamer } from "@/views/DataManagerApp/CrosswalkView/layoutLabel/useLayoutNamer";
import { AddColumnButton } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/AddColumnButton";
import { LayoutValuesNote } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutValuesNote";
import { MappingTable } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingTable/MappingTable";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { LayoutValues } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/useLayoutValues";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

type Props = {
  flow: CrosswalkFlow;
  context: CrosswalkContext;
  layout: CrosswalkDraft.Layout;
  valuesStatus: LayoutValues["status"];
  selectedColumnId: CrosswalkColumn.Id | undefined;
  onSelectColumn: (columnId: CrosswalkColumn.Id) => void;
};

/**
 * The section meta under the layout's name: Reference, or "+n with the
 * same layout" (the same message `LayoutName` shows in the stub).
 */
function useLayoutMeta({
  layout,
  context,
}: Readonly<{
  layout: CrosswalkDraft.Layout;
  context: CrosswalkContext;
}>): string | undefined {
  const { t } = useLingui();
  if (layout.isReference) {
    return t`Reference`;
  }
  const { otherDatasetCount } = getLayoutLabel(layout, context.datasetsById);
  return otherDatasetCount > 0
    ? plural(otherDatasetCount, {
        one: "+# with the same layout",
        other: "+# with the same layout",
      })
    : undefined;
}

/** Layout heading, value-reading note, mapping table, and Add column action. */
export function LayoutTableSection(props: Readonly<Props>): ReactNode {
  const { layout, context, flow } = props;
  const name = useLayoutNamer(context.datasetsById)(layout);
  const meta = useLayoutMeta({ layout, context });
  return (
    <AppViewSection title={name} meta={meta}>
      <Stack gap="sm" align="flex-start">
        <LayoutValuesNote status={props.valuesStatus} datasetName={name} />
        <MappingTable
          draft={flow.state.draft}
          layoutId={layout.id}
          entriesById={context.entriesById}
          selectedColumnId={props.selectedColumnId}
          onSelectColumn={props.onSelectColumn}
        />
        <AddColumnButton draft={flow.state.draft} dispatch={flow.dispatch} />
      </Stack>
    </AppViewSection>
  );
}
