import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { ContainerMaxWidthPField } from "@/views/DashboardApp/AvaPage/pfields/ContainerMaxWidthPField/ContainerMaxWidthPField";
import type { ContainerMaxWidthValue } from "@/views/DashboardApp/AvaPage/pfields/ContainerMaxWidthPField/ContainerMaxWidthPField";
import type { CustomField } from "@puckeditor/core";

/**
 * React hook that returns the Puck `CustomField` config for the container
 * max-width field. The field `label` is translated via the Lingui macro, so
 * this must be invoked from a React component / hook.
 */
// TODO(jpsyx): this should not be of type `unknown` and should be something
// more specific
/** Provides container max width p field config to calling components. */
// oxlint-disable-next-line eslint-js/max-len -- Typed hook API
export function useContainerMaxWidthPFieldConfig(): CustomField<ContainerMaxWidthValue> {
  const { t } = useLingui();

  return useMemo(() => {
    return {
      label: t`Container max width`,
      type: "custom",
      render: ContainerMaxWidthPField,
    };
  }, [t]);
}
