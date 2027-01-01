import { useLingui } from "@lingui/react/macro";
import { Button, Popover } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { useState } from "react";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { PageSetupPanel } from "./PageSetupPanel";
import { usePageSetupEdits } from "./usePageSetupEdits";
import type { ReactNode } from "react";

/** Opens the controls for a page's appearance and header. */
export function PageSetupButton(): ReactNode {
  const { t } = useLingui();
  const session = useDataPageEditorSession();
  const header = useDataPageAttribute("header");
  const style = useDataPageAttribute("style");
  const [opened, setOpened] = useState(false);
  const { canChange, ...edits } = usePageSetupEdits(session);
  if (session.isReadOnly) {
    return null;
  }
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      width={280}
      shadow="md"
      trapFocus
      returnFocus
    >
      <Popover.Target>
        <Button
          variant="subtle"
          color="neutral"
          size="compact-sm"
          leftSection={<IconSettings size={16} />}
          data-page-setup-trigger=""
          onClick={() => {
            if (opened || canChange()) {
              setOpened(!opened);
            }
          }}
        >{t`Page setup`}</Button>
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
