import { Trans, useLingui } from "@lingui/react/macro";
import { Box } from "@mantine/core";
import { IconWorldSearch } from "@tabler/icons-react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import type { BoxProps } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  boxProps: BoxProps;
  action: ReactNode;
};

/** Empty state shown when the public catalog has no published datasets yet. */
export function DataCatalogEmptyState({ boxProps, action }: Props): ReactNode {
  const { t } = useLingui();
  return (
    <Box {...boxProps}>
      <AppSlateEmptyState
        icon={<IconWorldSearch size={32} stroke={1.5} aria-hidden />}
        title={t`Nothing in the catalog yet`}
        message={
          <Trans>
            Avandar prepares public datasets and publishes them here. The
            catalog grows from what people ask for, so tell us which one you
            need.
          </Trans>
        }
        action={action}
      />
    </Box>
  );
}
