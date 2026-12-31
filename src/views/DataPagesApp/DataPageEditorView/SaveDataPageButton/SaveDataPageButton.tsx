import { getIsMacPlatform } from "@avandar/browser-utils";
import { Trans } from "@lingui/react/macro";
import { Button, Kbd } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";
import { IconDeviceFloppy } from "@tabler/icons-react";
import { useCallback } from "react";
import { DATA_PAGE_TOOLBAR_BUTTON_SIZE } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import { useDataPagePuck } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuck";
import classes from "./SaveDataPageButton.module.css";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

type Props = {
  onSave: (data: AvaPageData) => void;
};

/** Saves the current Puck data and exposes the platform keyboard shortcut. */
export function SaveDataPageButton({ onSave }: Props): ReactElement {
  const appState = useDataPagePuck((s) => {
    return s.appState;
  });
  const isMac = getIsMacPlatform();

  const onSaveClick = useCallback((): void => {
    onSave(appState.data as AvaPageData);
  }, [appState.data, onSave]);

  useHotkeys([["mod+S", onSaveClick]]);

  return (
    <Button
      size={DATA_PAGE_TOOLBAR_BUTTON_SIZE}
      leftSection={<IconDeviceFloppy size={16} />}
      onClick={onSaveClick}
      variant="default"
    >
      <Trans>Save</Trans>
      <span className={classes.saveDataPageButtonShortcut} aria-hidden>
        <Kbd unstyled className={classes.saveDataPageButtonKbdKey}>
          {isMac ? "⌘" : "Ctrl"}
        </Kbd>
        <Kbd unstyled className={classes.saveDataPageButtonKbdKey}>
          S
        </Kbd>
      </span>
    </Button>
  );
}
