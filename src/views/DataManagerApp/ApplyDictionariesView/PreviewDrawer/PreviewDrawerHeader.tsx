import { Trans, useLingui } from "@lingui/react/macro";
import { CloseButton, Group, Switch, Text, Title } from "@mantine/core";
import css from "@/views/DataManagerApp/ApplyDictionariesView/PreviewDrawer/ApplyPreviewDrawer.module.css";
import { PREVIEW_ROW_COUNT } from "@/views/DataManagerApp/ApplyDictionariesView/usePreviewRows";
import type { ReactNode } from "react";

type Props = {
  headingId: string;
  isOnlyTouched: boolean;
  onOnlyTouchedChange: (isOnlyTouched: boolean) => void;
  onClose: () => void;
};

/** Header bar for the apply dictionaries preview drawer. */
export function PreviewDrawerHeader(props: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const rowCountText = i18n.number(PREVIEW_ROW_COUNT);
  return (
    <Group
      className={css.applyPreviewHeader}
      justify="space-between"
      wrap="nowrap"
    >
      <Group gap="xs" align="baseline" wrap="nowrap">
        <Title order={2} size="h6" id={props.headingId}>
          <Trans>Preview data</Trans>
        </Title>
        <Text size="xs" c="dimmed">
          {t`First ${rowCountText} rows`}
        </Text>
      </Group>
      <Group gap="md" wrap="nowrap">
        <Switch
          size="xs"
          label={t`Only columns this touches`}
          checked={props.isOnlyTouched}
          onChange={(event) => {
            props.onOnlyTouchedChange(event.currentTarget.checked);
          }}
        />
        <CloseButton aria-label={t`Close preview`} onClick={props.onClose} />
      </Group>
    </Group>
  );
}
