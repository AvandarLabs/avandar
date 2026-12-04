import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Center } from "@mantine/core";
import { AppView } from "@/components/layouts/AppView/AppView";
import type { ReactNode } from "react";

/**
 * Error state shown when a dictionary's initial load fails in
 * `DataDictionaryView`.
 */
export function DataDictionaryLoadFailed(): ReactNode {
  const { t } = useLingui();
  return (
    <AppView>
      <Center flex={1} p="lg">
        <Callout
          maw={520}
          title={t`Dictionary failed to load`}
          message={t`The dictionary failed to load. Please try again later or reach out to support.`}
        />
      </Center>
    </AppView>
  );
}
