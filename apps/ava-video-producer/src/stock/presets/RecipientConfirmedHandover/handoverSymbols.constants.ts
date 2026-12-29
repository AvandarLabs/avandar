/** Goods symbols shared by offered units and the two receipt slips. */
export const HANDOVER_SYMBOLS: Record<
  "grain" | "blanket" | "soap" | "container",
  string
> = {
  grain: "M0 6 V-8 M0 0 L-6 -6 M0 -3 L6 -9",
  blanket: "M-7 -8 H7 V8 H-7 Z M-3 -8 V8",
  soap: "M-8 -5 Q0 -10 8 -5 V6 Q0 10 -8 6 Z",
  container: "M-7 -5 H7 V9 H-7 Z M-4 -5 V-9 H4 V-5",
};
