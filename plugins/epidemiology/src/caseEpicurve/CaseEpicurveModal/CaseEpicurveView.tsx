import { useT } from "@avandar/plugin-sdk";
import { Alert, Stack, Text } from "@avandar/plugin-ui";
import { CaseEpicurveChart } from "./CaseEpicurveChart";
import { CaseEpicurveControls } from "./CaseEpicurveControls";
import { CaseEpicurveDataTable } from "./CaseEpicurveDataTable";
import { CaseEpicurveFootnotes } from "./CaseEpicurveFootnotes";
import { useCaseEpicurveData } from "./useCaseEpicurveData";
import type { FetchRowsResult } from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

type Props = {
  rows: FetchRowsResult["rows"];
  isTruncated: boolean;
};

/**
 * The cases bucketed into an epicurve with its controls and a table of its
 * counts, plus a note for every case left out of the curve: records the
 * slot did not return, cases with no onset date, and cases before the
 * latest buckets the curve keeps. `CaseEpicurveModal` renders it once the
 * cases are read.
 */
export function CaseEpicurveView(props: Readonly<Props>): ReactNode {
  const t = useT();
  const data = useCaseEpicurveData(props.rows, props.isTruncated);

  if (props.rows.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t("caseEpicurve.noCases")}
      </Text>
    );
  }

  return (
    <Stack>
      {props.isTruncated ? (
        <Alert color="yellow">
          {t("caseEpicurve.truncated", { count: props.rows.length })}
        </Alert>
      ) : null}
      <CaseEpicurveControls
        interval={data.interval}
        onIntervalChange={data.setSelectedInterval}
        isStackedByDistrict={data.isStackedByDistrict}
        canStackByDistrict={data.canStackByDistrict}
        onIsStackedByDistrictChange={data.setIsStacked}
      />
      {data.epicurve.rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t("caseEpicurve.empty")}
        </Text>
      ) : (
        <>
          <CaseEpicurveChart epicurve={data.epicurve} />
          <CaseEpicurveDataTable epicurve={data.epicurve} />
        </>
      )}
      <CaseEpicurveFootnotes
        bucketCount={data.epicurve.rows.length}
        interval={data.interval}
        unchartedEarlierCount={data.unchartedEarlierCount}
        undatedCaseCount={data.undatedCaseCount}
        datedCaseCount={data.datedCaseCount}
      />
    </Stack>
  );
}
