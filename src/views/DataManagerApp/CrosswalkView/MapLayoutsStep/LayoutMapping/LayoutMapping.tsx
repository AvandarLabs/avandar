import { useState } from "react";
import { LayoutMappingFooter } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutMapping/LayoutMappingFooter";
import { LayoutRegions } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutMapping/LayoutRegions/LayoutRegions";
import { chooseSelectedColumnId } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/mapStepSelection/mapStepSelection";
import { useLayoutValues } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/useLayoutValues";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { CrosswalkSuggestionConsent } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useCrosswalkMeaningMatches/useCrosswalkMeaningMatches";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

type Props = {
  flow: CrosswalkFlow;
  context: CrosswalkContext;
  layout: CrosswalkDraft.Layout;
  suggestionConsent: CrosswalkSuggestionConsent;
};

function useSelectedColumn({
  draft,
  layoutId,
}: Readonly<{
  draft: CrosswalkDraft.T;
  layoutId: CrosswalkDraft.Layout["id"];
}>): [
  CrosswalkColumn.Id | undefined,
  (columnId: CrosswalkColumn.Id | undefined) => void,
] {
  const [chosenColumnId, setChosenColumnId] = useState(() => {
    return chooseSelectedColumnId(draft, layoutId, undefined);
  });
  const selectedColumnId = chooseSelectedColumnId(
    draft,
    layoutId,
    chosenColumnId,
  );
  // A chosen column that is gone falls back once and stays there, so later
  // edits to the fills never move the selection by themselves.
  if (selectedColumnId !== chosenColumnId) {
    setChosenColumnId(selectedColumnId);
  }
  return [selectedColumnId, setChosenColumnId];
}

/** The shown layout: its regions and its footer. */
export function LayoutMapping(props: Readonly<Props>): ReactNode {
  const { flow, context, layout, suggestionConsent } = props;
  const { draft, readLayoutIds } = flow.state;
  const values = useLayoutValues({
    draft,
    layoutId: layout.id,
    readLayoutIds,
    context,
    dispatch: flow.dispatch,
  });
  const [selectedColumnId, setSelectedColumnId] = useSelectedColumn({
    draft,
    layoutId: layout.id,
  });
  return (
    <>
      <LayoutRegions
        flow={flow}
        context={context}
        layout={layout}
        values={values}
        selectedColumnId={selectedColumnId}
        onSelectColumn={setSelectedColumnId}
      />
      <LayoutMappingFooter
        flow={flow}
        context={context}
        layout={layout}
        values={values}
        suggestionConsent={suggestionConsent}
      />
    </>
  );
}
