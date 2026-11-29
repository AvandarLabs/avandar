import type { ReceivedThemeAcknowledgement } from "../ThemeExportState/ThemeExportState";
import type { RefObject } from "react";

/** Identity tuple tying a draft preview and export to one revision. */
export type DraftRevisionIdentity = {
  requestKey: string;
  themeHash: string;
  filmFontSignature?: string;
};

/** Replies and revision-scoped acknowledgement state for one film iframe. */
export type PlayerReplies = {
  id: string;
  currentRevision: DraftRevisionIdentity;
  lastValidRevision?: DraftRevisionIdentity;
  currentAcknowledgement?: ReceivedThemeAcknowledgement;
  paths: string[];
};

/** Ref to the live same-origin film player. */
export type Player = RefObject<HTMLIFrameElement | null>;
