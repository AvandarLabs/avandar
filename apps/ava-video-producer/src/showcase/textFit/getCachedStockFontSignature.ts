const SIGNATURES = new WeakMap<object, Map<string, string>>();

/** Reuses dependency signatures when the declared font-bearing slots match. */
export function getCachedStockFontSignature(
  options: Readonly<{
    source: object;
    preset: string;
    slots: ReadonlyArray<
      Readonly<{
        slotId: string;
        tokenPath: string;
        purpose?: string;
        role: object;
      }>
    >;
    calculate: () => string;
  }>,
): string {
  let signatures = SIGNATURES.get(options.source);
  if (!signatures) {
    signatures = new Map();
    SIGNATURES.set(options.source, signatures);
  }
  const key = JSON.stringify([
    options.preset,
    options.slots.map(({ slotId, tokenPath, purpose, role }) => {
      return {
        slotId,
        tokenPath,
        purpose,
        role,
      };
    }),
  ]);
  const cached = signatures.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const signature = options.calculate();
  signatures.set(key, signature);
  return signature;
}
