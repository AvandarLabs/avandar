import { useT } from "@avandar/plugin-sdk";
import { Text } from "@avandar/plugin-ui";
import { CaseEpicurveChart } from "../CaseEpicurveChart";
import { CaseEpicurveDataTable } from "../CaseEpicurveDataTable";
import type { PluginVizTransformResult } from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

type Props = {
  epicurve: PluginVizTransformResult;
};

/**
 * Renders the epicurve chart and data table, or an empty state for
 * `CaseEpicurveView`.
 */
export function CaseEpicurveResults({ epicurve }: Readonly<Props>): ReactNode {
  const t = useT();
  if (epicurve.rows.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t("caseEpicurve.empty")}
      </Text>
    );
  }
  return (
    <>
      <CaseEpicurveChart epicurve={epicurve} />
      <CaseEpicurveDataTable epicurve={epicurve} />
    </>
  );
}
