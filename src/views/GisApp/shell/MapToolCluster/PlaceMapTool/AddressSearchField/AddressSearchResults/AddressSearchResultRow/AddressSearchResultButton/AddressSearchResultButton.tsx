import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { UnstyledButton } from "@mantine/core";
import { useId } from "react";
import css from "./AddressSearchResultButton.module.css";
import type { PreviewActions } from "../../AddressSearchResults.types";
import type {
  GeocodeCandidate,
  GeocodePrecision,
} from "@sbfn/geocode/GeocoderProvider.types";
import type { ReactNode } from "react";

type Props = {
  candidate: GeocodeCandidate;
  ordinal: number;
  hasDuplicateLabel: boolean;
  actions: PreviewActions;
  onPick: (candidate: GeocodeCandidate) => void;
};

const PRECISION_LABELS = {
  building: msg`Building match`,
  place: msg`Place match`,
  street: msg`Approximate street location`,
  district: msg`Approximate district location`,
  city: msg`Approximate city location`,
  region: msg`Approximate region location`,
  postcode: msg`Approximate postcode location`,
  country: msg`Approximate country location`,
  unknown: msg`Precision unknown`,
} satisfies Record<GeocodePrecision, unknown>;

/** Selects a match and displays its address, precision and coordinates. */
export function AddressSearchResultButton({
  candidate,
  ordinal,
  hasDuplicateLabel,
  actions,
  onPick,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const id = useId();
  const label = candidate.label;
  const latitude = String(candidate.latitude);
  const longitude = String(candidate.longitude);
  const precision = i18n._(
    PRECISION_LABELS[candidate.precision ?? "unknown"] ??
      PRECISION_LABELS.unknown,
  );
  return (
    <UnstyledButton
      type="button"
      className={css.addressSearchResult}
      aria-label={
        hasDuplicateLabel ? i18n._(msg`${label}, match ${ordinal}`) : label
      }
      aria-describedby={`${id}-details`}
      onClick={() => {
        actions.clear();
        onPick(candidate);
      }}
    >
      <span className={css.addressSearchOrdinal} aria-hidden="true">
        {ordinal}
      </span>
      <span className={css.addressSearchResultDetails}>
        <span dir="auto">{label}</span>
        <span id={`${id}-details`} className={css.addressSearchEvidence}>
          {precision}
          <br />
          {i18n._(msg`Location: ${latitude}, ${longitude}`)}
        </span>
      </span>
    </UnstyledButton>
  );
}
