import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { usePageView } from "@/views/DataPageView/page/PageView/PageViewContext";
import { PageSetupPanel } from "./PageSetupPanel";
import { usePageSetupEdits } from "./usePageSetupEdits";
import type { ReactNode } from "react";

function useCloseSetupForPreview(isReadingOnly: boolean) {
  const [opened, setOpened] = useState(false);
  useEffect(
    function closeSetupForPreview() {
      if (isReadingOnly) {
        setOpened(false);
      }
    },
    [isReadingOnly],
  );
  return [opened, setOpened] as const;
}

type TriggerOptions = {
  label: string;
  isReadingOnly: boolean;
  opened: boolean;
  canChange: () => boolean;
  setOpened: (opened: boolean) => void;
};

function _renderSetupTrigger({
  label,
  isReadingOnly,
  opened,
  canChange,
  setOpened,
}: Readonly<TriggerOptions>): ReactNode {
  return (
    <Button
      variant="subtle"
      color="neutral"
      size="compact-sm"
      leftSection={<IconSettings size={16} />}
      data-page-setup-trigger=""
      disabled={isReadingOnly}
      onClick={() => {
        if (opened || canChange()) {
          setOpened(!opened);
        }
      }}
    >
      {label}
    </Button>
  );
}

/** Opens the controls for a page's appearance and header. */
export function PageSetupButton(): ReactNode {
  const { t } = useLingui();
  const session = useDataPageEditorSession();
  const { isReadingOnly } = usePageView();
  const header = useDataPageAttribute("header");
  const style = useDataPageAttribute("style");
  const [opened, setOpened] = useCloseSetupForPreview(isReadingOnly);
  const { canChange, ...edits } = usePageSetupEdits(session);
  if (session.isReadOnly) {
    return null;
  }
  return (
    <Popover
      opened={opened && !isReadingOnly}
      onChange={setOpened}
      position="bottom-start"
      width={280}
      shadow="md"
      trapFocus
      returnFocus={!isReadingOnly}
    >
      <Popover.Target>
        {_renderSetupTrigger({
          label: t`Page setup`,
          isReadingOnly,
          opened,
          canChange,
          setOpened,
        })}
      </Popover.Target>
      <Popover.Dropdown>
        <PageSetupPanel
          header={header}
          style={style}
          showTitle={Boolean(header.hideTitle)}
          {...edits}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
