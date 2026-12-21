import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { AddressSearchInput } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchInput";
import { AddressSearchResults } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults";
import { AddressSearchStatus } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchStatus";
import { useAddressSearch } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/useAddressSearch";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { ReactNode } from "react";

type Props = {
  getBiasBox: PlaceToolController["getBiasBox"];
  onPick: (candidate: GeocodeCandidate) => void;
};

/**
 * Finds a public place by address for the place tool. Its help text says
 * the search leaves Avandar, so contact home addresses (protected health
 * information) must never be typed here.
 */
export function AddressSearchField({
  getBiasBox,
  onPick,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const lang = i18n.locale.split("-")[0] ?? "en";
  const { text, setText, state, submit, retry, cooldownState } =
    useAddressSearch({ getBiasBox, lang });
  const isPending = state.kind === "pending";
  const isCoolingDown = cooldownState === "waiting";
  const canRetry =
    state.kind === "offline" ||
    state.kind === "timeout" ||
    state.kind === "limited" ||
    state.kind === "unavailable";
  return (
    <Stack gap={4}>
      <AddressSearchInput
        text={text}
        setText={setText}
        submit={submit}
        isPending={isPending}
        isInvalid={state.kind === "invalid"}
        isCoolingDown={isCoolingDown}
      />
      <AddressSearchStatus state={state} cooldownState={cooldownState} />
      {canRetry ? (
        <Button
          type="button"
          variant="default"
          size="xs"
          disabled={isCoolingDown}
          onClick={retry}
        >
          {t`Try again`}
        </Button>
      ) : null}
      {state.kind === "success" && state.candidates.length > 0 ? (
        <AddressSearchResults candidates={state.candidates} onPick={onPick} />
      ) : null}
    </Stack>
  );
}
