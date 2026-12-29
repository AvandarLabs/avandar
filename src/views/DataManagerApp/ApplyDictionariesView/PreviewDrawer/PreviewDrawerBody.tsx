import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Center, Loader } from "@mantine/core";
import { PreviewTable } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/PreviewTable";
import type { PreviewColumnPlan } from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/previewColumns";
import type { PreviewRow } from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { TaggedRead } from "@/views/DataManagerApp/ApplyDictionariesView/useTaggedRead";
import type { ReactNode } from "react";

type Props = {
  rows: TaggedRead<PreviewRow[]>;
  shown: ReadonlyArray<{ index: number; plan: PreviewColumnPlan }>;
};

/** Body of the preview drawer: loader, error callout, or preview table. */
export function PreviewDrawerBody(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  if (props.rows.status === "reading") {
    return (
      <Center p="lg">
        <Loader size="sm" />
      </Center>
    );
  }
  if (props.rows.status === "failed") {
    return (
      <Center p="lg">
        <Callout
          maw={520}
          title={t`The preview could not be read`}
          message={t`Avandar could not read this dataset's first rows. Saving still works.`}
        />
      </Center>
    );
  }
  return <PreviewTable shown={props.shown} rows={props.rows.result} />;
}
