import { Group, Text } from "@mantine/core";
import { clsx } from "clsx";
import { QueryFilterOperator } from "$/models/queries/StructuredQuery/QueryFilterOperator/QueryFilterOperator";
import { QueryFilterValidation } from "$/models/queries/StructuredQuery/QueryFilterValidation/QueryFilterValidation";
import { queryFilterValidationLabel } from "@/views/DataExplorerApp/copy/queryFilterValidationLabel";
import { getFilterControlsContext } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/filterControlHelpers";
import { getFilterValueFromLibraryValue } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/filterTreeConversionHelpers/filterTreeConversionHelpers";
import { FilterValueEditor } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/FilterValueEditor/FilterValueEditor";
import { MatchCaseToggle } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/MatchCaseToggle";
import classes from "./FilterValueEditorControl.module.css";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { FilterControlsContext } from "@/views/DataExplorerApp/QueryForm/QueryFiltersField/filterControlHelpers";
import type { ReactNode } from "react";
import type { ValueEditorProps } from "react-querybuilder";

type Props = ValueEditorProps;

type BuildFilterRuleStateResult = {
  ruleId: string;
  dataType: AvaDataType.T | undefined;
  filterValue: StructuredQuery.FilterRule["value"];
  operator: StructuredQuery.FilterOperator;
  isMatchCase: boolean;
  reason: ReturnType<typeof QueryFilterValidation.validateRule>;
  isUnfinished: boolean;
};

function _buildFilterRuleState({
  props,
  filterContext,
}: {
  props: Props;
  filterContext: FilterControlsContext;
}): BuildFilterRuleStateResult {
  const ruleId = props.rule.id ?? "";
  const dataType = filterContext.columnTypes[props.field as QueryColumn.Id];
  const isMatchCase = filterContext.matchCaseById[ruleId] === true;
  // react-querybuilder types `value` as `any`, so it is narrowed before every
  // downstream check runs against it.
  const filterValue = getFilterValueFromLibraryValue(props.value);
  const operator: StructuredQuery.FilterOperator =
    QueryFilterOperator.isOperator(props.operator) ? props.operator : "=";
  const filterRule: StructuredQuery.FilterRule = {
    type: "rule",
    id: ruleId,
    columnId: props.field as QueryColumn.Id,
    ...(dataType === undefined ? {} : { columnDataType: dataType }),
    operator,
    value: filterValue,
    ...(isMatchCase ? { matchCase: true } : {}),
  };
  return {
    ruleId,
    dataType,
    filterValue,
    operator,
    isMatchCase,
    reason: QueryFilterValidation.validateRule(filterRule),
    isUnfinished: !QueryFilterValidation.isRuleComplete(filterRule),
  };
}

/**
 * Value editor plus, for text operators, the Match case toggle, plus the
 * reason the rule is not being applied when there is one.
 */
export function FilterValueEditorControl(props: Props): ReactNode {
  const filterContext = getFilterControlsContext(props.context);
  const state = _buildFilterRuleState({ props, filterContext });

  return (
    <>
      <Group
        gap="xs"
        wrap="nowrap"
        className={clsx(
          classes.filterValueControlSlot,
          state.isUnfinished && classes.filterValueControlNotApplied,
        )}
      >
        <FilterValueEditor
          operator={state.operator}
          dataType={state.dataType}
          value={state.filterValue}
          onChange={(nextFilterValue) => {
            props.handleOnChange(nextFilterValue);
          }}
          onCommit={filterContext.commitNow}
        />
        <MatchCaseToggle
          operator={state.operator}
          dataType={state.dataType}
          matchCase={state.isMatchCase}
          onChange={(nextMatchCase) => {
            filterContext.setMatchCase(state.ruleId, nextMatchCase);
          }}
        />
      </Group>
      {state.reason ? (
        <Text
          size="xs"
          c="orange.7"
          className={classes.filterValueControlMessage}
        >
          {queryFilterValidationLabel(state.reason)}
        </Text>
      ) : null}
    </>
  );
}
