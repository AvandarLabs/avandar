/** The fixed words of the calculation. All others come from the input. */
export const PERMISSION_WORDS = {
  /** Beside the mark of the role that the action needs. */
  required: "Required",
  /** Beside the waiting place of the ring. */
  effective: "Effective",
  /** Under a grant that the restriction leaves out. */
  restricted: "Restricted app default",
  /** Under a grant that is not eligible. */
  ineligible: "Ineligible",
} as const;
