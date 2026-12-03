import { useT } from "@avandar/plugin-sdk";
import { Button, Stack } from "@avandar/plugin-ui";
import { useId, useState } from "react";
import { CaseEpicurveTableGrid } from "./CaseEpicurveTableGrid/CaseEpicurveTableGrid";
import type { PluginVizTransformResult } from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

type Props = {
  epicurve: PluginVizTransformResult;
};

/**
 * The case epicurve as a table, one row per bucket and one column per
 * series, behind a "Show as table" button. It gives screen reader users
 * the counts the chart draws, and everyone the exact numbers the tooltip
 * shows on hover. `CaseEpicurveView` renders it beneath the chart.
 */
export function CaseEpicurveDataTable({
  epicurve,
}: Readonly<Props>): ReactNode {
  const t = useT();
  const tableId = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Stack gap="xs" align="flex-start">
      <Button
        variant="subtle"
        size="xs"
        aria-expanded={isOpen}
        aria-controls={tableId}
        onClick={() => {
          setIsOpen((wasOpen) => {
            return !wasOpen;
          });
        }}
      >
        {isOpen ? t("caseEpicurve.hideTable") : t("caseEpicurve.showTable")}
      </Button>
      <Stack id={tableId} w="100%" gap={0}>
        {isOpen ? <CaseEpicurveTableGrid epicurve={epicurve} /> : null}
      </Stack>
    </Stack>
  );
}
