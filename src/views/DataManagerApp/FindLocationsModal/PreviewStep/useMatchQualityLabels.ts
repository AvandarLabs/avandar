import { useLingui } from "@lingui/react/macro";
import type { GeocodePrecision } from "$/utils/geocoding/geocoding.types";

/** How close a match is, in words, for each quality a lookup can have. */
export function useMatchQualityLabels(): Record<GeocodePrecision, string> {
  const { t } = useLingui();
  return {
    address: t`Exact address`,
    street: t`Street`,
    district: t`District or town`,
    region: t`Region`,
  };
}
