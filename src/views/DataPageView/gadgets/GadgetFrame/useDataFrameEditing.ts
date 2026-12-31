import { useRef, useState } from "react";
import { getSettingsBurst } from "./getSettingsBurst";
import type { Json } from "$/types/database.types";
import type { GadgetFrameProps } from "./GadgetFrame.types";
import type { Dispatch, RefObject, SetStateAction } from "react";

type UseDataFrameEditingResult = {
  addedFilterId: string | undefined;
  openAddedFilter: (filterId: string) => void;
  closeAddedFilter: () => void;
  settingsOpen: boolean;
  setSettingsOpen: Dispatch<SetStateAction<boolean>>;
  announcement: string;
  region: RefObject<HTMLElement | null>;
  saveSettings: (settings: Json) => void;
  added: (message: string) => void;
};

/** What a data block's frame keeps track of while its author edits it. */
export function useDataFrameEditing({
  block,
  onChange,
}: Pick<GadgetFrameProps, "block" | "onChange">): UseDataFrameEditingResult {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [addedFilterId, setAddedFilterId] = useState<string>();
  const region = useRef<HTMLElement>(null);
  const saveSettings = (settings: Json) => {
    onChange?.(
      { settings },
      getSettingsBurst({ before: block.settings, after: settings }),
    );
  };
  const added = (message: string) => {
    setAnnouncement(message);
    region.current?.focus();
  };
  // Closes the settings, so that the new filter's chip can be chosen from.
  const openAddedFilter = (filterId: string) => {
    setSettingsOpen(false);
    setAddedFilterId(filterId);
  };
  return {
    addedFilterId,
    openAddedFilter,
    closeAddedFilter: () => {
      setAddedFilterId(undefined);
    },
    settingsOpen,
    setSettingsOpen,
    announcement,
    region,
    saveSettings,
    added,
  };
}
