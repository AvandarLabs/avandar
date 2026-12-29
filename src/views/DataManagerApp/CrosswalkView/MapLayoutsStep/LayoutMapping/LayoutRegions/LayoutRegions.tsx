import { AppViewBody } from "@/components/layouts/AppView/AppViewBody/AppViewBody";
import { LayoutTableSection } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutMapping/LayoutRegions/LayoutTableSection";
import { LayoutPane } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutPane/LayoutPane";
import { LayoutStub } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutStub/LayoutStub";
import css from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MapLayoutsStep.module.css";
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
  values: LayoutValues;
  selectedColumnId: CrosswalkColumn.Id | undefined;
  onSelectColumn: (columnId: CrosswalkColumn.Id) => void;
};

/** The side pane for the selected column, or no rail when none is. */
function _buildRail(props: Readonly<Props>): ReactNode {
  if (props.selectedColumnId === undefined) {
    return undefined;
  }
  return (
    <LayoutPane
      draft={props.flow.state.draft}
      context={props.context}
      layout={props.layout}
      values={props.values}
      selectedColumnId={props.selectedColumnId}
      dispatch={props.flow.dispatch}
    />
  );
}

/** The stub, the layout's table, and the side pane, left to right. */
export function LayoutRegions(props: Readonly<Props>): ReactNode {
  const { flow, context, layout, values, selectedColumnId } = props;
  return (
    <div className={css.mapLayoutsBody}>
      <LayoutStub
        draft={flow.state.draft}
        datasetsById={context.datasetsById}
        selectedLayoutId={layout.id}
        onSelectLayout={(layoutId) => {
          void flow.selectLayout(layoutId);
        }}
      />
      <AppViewBody className={css.mapLayoutsMain} rail={_buildRail(props)}>
        <LayoutTableSection
          flow={flow}
          context={context}
          layout={layout}
          valuesStatus={values.status}
          selectedColumnId={selectedColumnId}
          onSelectColumn={props.onSelectColumn}
        />
      </AppViewBody>
    </div>
  );
}
