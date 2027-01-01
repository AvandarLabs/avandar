import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { FilterSettings } from "@/views/DataPageView/page/filters/FilterSettings/FilterSettings";
import { focusOnMount } from "./focusOnMount";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof FilterSettings> & { onBack: () => void };

/** A filter's settings, with the way back to its choices. */
export function FilterSettingsView({
  onBack,
  ...settingsProps
}: Readonly<Props>): ReactNode {
  return (
    <Stack gap="sm">
      <Button
        variant="subtle"
        color="neutral"
        size="compact-sm"
        w="fit-content"
        ref={focusOnMount}
        leftSection={<IconArrowLeft size={14} aria-hidden />}
        onClick={onBack}
      >
        <Trans>Back</Trans>
      </Button>
      <FilterSettings {...settingsProps} />
    </Stack>
  );
}
