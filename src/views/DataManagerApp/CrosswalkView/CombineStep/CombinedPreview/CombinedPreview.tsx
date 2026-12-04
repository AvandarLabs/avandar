import { Callout } from "@avandar/ui";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { CombinedPreviewTable } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedPreviewTable";
import { CombinedReadingPreview } from "@/views/DataManagerApp/CrosswalkView/CombineStep/CombinedPreview/CombinedReadingPreview";
import type { CombinedPreviewRead } from "@/views/DataManagerApp/CrosswalkView/CombineStep/useCombinedPreview/useCombinedPreview";
import type { ReactNode } from "react";

type Props = {
  preview: CombinedPreviewRead;
  columnNames: readonly string[];
  /** How many datasets the combined dataset stacks. */
  datasetCount: number;
};

/** "40 rows from 3 datasets", once the rows are counted. */
function usePreviewMeta(props: Readonly<Props>): string | undefined {
  const { t } = useLingui();
  if (props.preview.status !== "ready") {
    return undefined;
  }
  const rowsText = plural(props.preview.result.rowCount, {
    one: "# row",
    other: "# rows",
  });
  const datasetsText = plural(props.datasetCount, {
    one: "# dataset",
    other: "# datasets",
  });
  return t`${rowsText} from ${datasetsText}`;
}

/**
 * The stacked rows as the combined dataset will hold them: the row count
 * and the first 20 rows. Reading says that the first combine loads every
 * dataset onto this device and can take minutes.
 */
export function CombinedPreview(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelId = useId();
  const { preview } = props;
  return (
    <AppViewSection
      title={
        <span id={labelId}>
          <Trans>Preview</Trans>
        </span>
      }
      meta={usePreviewMeta(props)}
    >
      {preview.status === "reading" ? (
        <CombinedReadingPreview
          datasetCount={props.datasetCount}
          progress={preview.progress}
        />
      ) : null}
      {preview.status === "failed" ? (
        <Callout
          titleOrder={3}
          titleSize="sm"
          messageSize="sm"
          title={t`The preview could not be read`}
          message={t`Avandar could not combine these datasets on this device. Check the mappings and try again.`}
        />
      ) : null}
      {preview.status === "ready" ? (
        <CombinedPreviewTable
          rows={preview.result.rows}
          columnNames={props.columnNames}
          labelId={labelId}
        />
      ) : null}
    </AppViewSection>
  );
}
