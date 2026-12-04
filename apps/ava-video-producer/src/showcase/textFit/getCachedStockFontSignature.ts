import { getOrInsertCacheEntry } from "../../stock/caching/getOrInsertCacheEntry";

/** A declared slot's font-bearing identity. */
type FontSignatureSlot = {
  slotId: string;
  tokenPath: string;
  purpose?: string;
  role: object;
};

type Options = {
  source: object;
  preset: string;
  slots: ReadonlyArray<Readonly<FontSignatureSlot>>;
  calculate: () => string;
};

const SIGNATURES = new WeakMap<object, Map<string, string>>();

/** Reuses dependency signatures when the declared font-bearing slots match. */
export function getCachedStockFontSignature({
  source,
  preset,
  slots,
  calculate,
}: Readonly<Options>): string {
  const signatures = getOrInsertCacheEntry({
    cache: SIGNATURES,
    key: source,
    create: () => {
      return new Map<string, string>();
    },
  });
  const key = JSON.stringify([
    preset,
    slots.map(({ slotId, tokenPath, purpose, role }) => {
      return { slotId, tokenPath, purpose, role };
    }),
  ]);
  return getOrInsertCacheEntry({ cache: signatures, key, create: calculate });
}
