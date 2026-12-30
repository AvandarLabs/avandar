import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { useState } from "react";
import { VizSettingsFormBody } from "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/VizSettingsFormBody";
import { AdvancedSql } from "../GadgetSetup/AdvancedSql";
import { AskInWords } from "../GadgetSetup/AskInWords";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { bindChartColumns } from "./bindChartColumns/bindChartColumns";
import type { ReactNode } from "react";

type ChartExtraSettingsProps = Readonly<{
  blockId?: string;
  baseQueryKey: string;
  query: Settings["query"];
  writeQuery: (
    query: Settings["query"],
    columns?: readonly QueryResult.Column[],
  ) => void;
  bound: ReturnType<typeof bindChartColumns>;
  rows?: QueryResult.T["data"];
  writeConfig: (config: AvaVizConfig.T) => void;
}>;

/** Shows the optional prompt, formatting, and SQL fields for chart settings. */
export function ChartExtraSettings(props: ChartExtraSettingsProps): ReactNode {
  const { blockId, baseQueryKey, query, writeQuery, bound, rows, writeConfig } =
    props;
  const [colors, setColors] = useState(false);
  return (
    <>
      <AskInWords
        key={baseQueryKey}
        question={query.question}
        onChange={writeQuery}
      />
      <Button
        variant="subtle"
        color="gray"
        aria-expanded={colors}
        onClick={() => {
          setColors(!colors);
        }}
      >
        <Trans>Colors and labels</Trans>
      </Button>
      {colors ? (
        <VizSettingsFormBody
          columns={bound.columns}
          data={rows ?? []}
          vizConfig={bound.vizConfig}
          onVizConfigChange={writeConfig}
        />
      ) : null}
      <AdvancedSql
        key={blockId}
        baseQueryKey={baseQueryKey}
        sql={query.sql}
        onChange={writeQuery}
      />
    </>
  );
}
