/** Pointer and keyboard preview ownership. */
export type PreviewOwner = "hovered" | "focused";

/** Actions used by result rows to claim, clear, or center a temporary pin. */
export type PreviewActions = {
  claim: (owner: PreviewOwner, ordinal: number) => void;
  release: (owner: PreviewOwner, ordinal: number) => void;
  show: (ordinal: number) => void;
  clear: () => void;
};
