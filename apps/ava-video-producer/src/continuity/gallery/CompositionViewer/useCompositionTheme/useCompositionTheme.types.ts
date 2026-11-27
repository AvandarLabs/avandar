import type { DraftPreviewState } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus.types";
import type { ReceivedThemeAcknowledgement } from "../ThemeExportState/ThemeExportState";
import type { RefObject } from "react";

/** Replies and unified fit-preview state scoped to one live film iframe. */
export type PlayerReplies = {
  id: string;
  previewState: DraftPreviewState;
  currentAcknowledgement?: ReceivedThemeAcknowledgement;
  paths: string[];
};

/** Ref to the live same-origin film player. */
export type Player = RefObject<HTMLIFrameElement | null>;
