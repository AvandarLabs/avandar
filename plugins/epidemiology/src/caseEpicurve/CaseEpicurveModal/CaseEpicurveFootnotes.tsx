import { useT } from "@avandar/plugin-sdk";
import { Text } from "@avandar/plugin-ui";
import type { EpicurveInterval } from "../../epicurve/getBucketStartFromDate/getBucketStartFromDate";
import type { ReactNode } from "react";

type Props = {
  bucketCount: number;
  interval: EpicurveInterval;
  unchartedEarlierCount: number;
  undatedCaseCount: number;
  datedCaseCount: number;
};

/** Footnotes for capped earlier buckets and cases missing onset dates. */
export function CaseEpicurveFootnotes({
  bucketCount,
  interval,
  unchartedEarlierCount,
  undatedCaseCount,
  datedCaseCount,
}: Readonly<Props>): ReactNode {
  const t = useT();

  return (
    <>
      {unchartedEarlierCount > 0 ? (
        <Text size="xs" c="dimmed">
          {t("caseEpicurve.bucketsCapped", {
            count: bucketCount,
            interval,
            omitted: unchartedEarlierCount,
          })}
        </Text>
      ) : null}
      {undatedCaseCount > 0 && datedCaseCount > 0 ? (
        <Text size="xs" c="dimmed">
          {t("caseEpicurve.undated", { count: undatedCaseCount })}
        </Text>
      ) : null}
    </>
  );
}
