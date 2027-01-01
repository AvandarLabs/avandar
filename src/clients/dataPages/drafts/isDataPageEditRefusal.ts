/** Identifies the draft write and copy RPCs' refusal to edit the original. */
export function isDataPageEditRefusal(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "hint" in error &&
    error.hint === "data_page_not_editable"
  );
}
