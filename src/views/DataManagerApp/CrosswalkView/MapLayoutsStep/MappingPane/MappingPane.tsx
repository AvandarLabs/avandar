import { Stack } from "@mantine/core";
import { useId, useMemo } from "react";
import { buildCodeListLookups } from "@/lib/crosswalks/buildCodeListLookups/buildCodeListLookups";
import { ColumnSettings } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/ColumnSettings/ColumnSettings";
import { FillSection } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/FillSection";
import { MappingPaneHeading } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPaneHeading";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { MappingPaneProps } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/MappingPane.types";
import type { ReactNode } from "react";

type Props = MappingPaneProps;

/**
 * Step 2's side pane: the selected column of the combined dataset, its own
 * settings, and how the selected layout fills it, with an example of what
 * that gives and Accept or Reject while the fill is a suggestion. Every
 * change is stored as a confirmed fill. Its controls keep their own state
 * (typed text, own-format and own-factor choices), so mount it with a key
 * per layout and column.
 */
export function MappingPane(props: Readonly<Props>): ReactNode {
  const headingId = useId();
  const { layout, column, dispatch, context } = props;
  const lookups = useMemo(() => {
    return buildCodeListLookups(context.entriesById);
  }, [context.entriesById]);
  const setFill = (fill: CrosswalkMapping.Fill): void => {
    dispatch({
      type: "fill_set",
      layoutId: layout.id,
      columnId: column.id,
      fill,
    });
  };
  return (
    <section aria-labelledby={headingId}>
      <Stack gap="md">
        <MappingPaneHeading id={headingId} column={column} />
        <ColumnSettings
          draft={props.draft}
          column={column}
          context={context}
          dispatch={dispatch}
        />
        <FillSection {...props} lookups={lookups} setFill={setFill} />
      </Stack>
    </section>
  );
}
