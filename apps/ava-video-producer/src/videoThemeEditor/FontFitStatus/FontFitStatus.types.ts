/** Formatted fit diagnostic naming item, field, slot, face, and bounds. */
export type FormattedFitDiagnostic = {
  item: string;
  field: string;
  slotId: string;
  tokenPath: string;
  face: string;
  detail: string;
  message: string;
};

/** Save eligibility separating capability errors from content-fit warnings. */
export type ThemeSavePolicy = {
  canSave: boolean;
  blockReason?: "capability-invalid";
  hasFitWarning: boolean;
  warningMessage?: string;
};
