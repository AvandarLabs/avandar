import { MapLayoutsFooter } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MapLayoutsFooter";
import { hasSuggestions } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/mapStepSelection/mapStepSelection";
import { SuggestMatchesButton } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/SuggestMatchesButton/SuggestMatchesButton";
import { useCrosswalkMeaningMatches } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useCrosswalkMeaningMatches/useCrosswalkMeaningMatches";
import { useMapStepActions } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useMapStepActions/useMapStepActions";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { CrosswalkContext } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";
import type { CrosswalkSuggestionConsent } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useCrosswalkMeaningMatches/useCrosswalkMeaningMatches";
import type { LayoutValues } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/useLayoutValues";
import type { CrosswalkFlow } from "@/views/DataManagerApp/CrosswalkView/useCrosswalkFlow/useCrosswalkFlow";
import type { ReactNode } from "react";

type Props = {
  flow: CrosswalkFlow;
  context: CrosswalkContext;
  layout: CrosswalkDraft.Layout;
  values: LayoutValues;
  suggestionConsent: CrosswalkSuggestionConsent;
};

/** Footer wired to meaning-match suggestions and map-step layout actions. */
export function LayoutMappingFooter(props: Readonly<Props>): ReactNode {
  const { flow, layout } = props;
  const actions = useMapStepActions(flow);
  const meaningMatches = useCrosswalkMeaningMatches({
    draft: flow.state.draft,
    layoutId: layout.id,
    context: props.context,
    targets: props.values.targets,
    profilesBySourceColumn: props.values.profilesBySourceColumn,
    suggestionConsent: props.suggestionConsent,
    dispatch: flow.dispatch,
  });
  return (
    <MapLayoutsFooter
      layout={layout}
      hasSuggestions={hasSuggestions(flow.state.draft, layout.id)}
      isSaving={flow.isSaving}
      suggestMatches={<SuggestMatchesButton meaningMatches={meaningMatches} />}
      onSkip={() => {
        void actions.skip(layout.id);
      }}
      onReopen={() => {
        void actions.reopen(layout.id);
      }}
      onAcceptAll={() => {
        void actions.acceptAll(layout.id);
      }}
      onConfirm={() => {
        void actions.confirmAndNext(layout.id);
      }}
    />
  );
}
