import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { Logger } from "@/utils/Logger";
import { createAddressSearchCounters } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/addressSearchCounters/addressSearchCounters";
import { AddressSearchInput } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchInput";
import { AddressSearchResults } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults/AddressSearchResults";
import { AddressSearchStatus } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchStatus";
import { useAddressSearch } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/useAddressSearch";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { AddressSearchState } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/useAddressSearch";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { ReactNode } from "react";

type Props = {
  getBiasBox: PlaceToolController["getBiasBox"];
  previewAddress: PlaceToolController["previewAddress"];
  onPick: (candidate: GeocodeCandidate) => void;
};

function _canRetry(state: AddressSearchState): boolean {
  return (
    state.kind === "offline" ||
    state.kind === "timeout" ||
    state.kind === "limited" ||
    state.kind === "unavailable"
  );
}

function useFieldCounters(onPick: Props["onPick"]) {
  const [counters] = useState(createAddressSearchCounters);
  useLayoutEffect(
    function reportActionsOnUnmount() {
      return () => {
        try {
          const counts = counters.readAddressCounts();
          if (counts.submit || counts.retry || counts.pick) {
            Logger.log("Address search actions", counts);
          }
        } catch {
          // Logging must never interrupt field teardown.
        }
      };
    },
    [counters],
  );
  return {
    counters,
    pick: (candidate: GeocodeCandidate) => {
      counters.recordAddressAction("pick");
      onPick(candidate);
    },
  };
}

/**
 * Finds a public place by address for the place tool. Its help text says
 * the search leaves Avandar, so contact home addresses (protected health
 * information) must never be typed here.
 */
export function AddressSearchField({
  getBiasBox,
  previewAddress,
  onPick,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();
  const lang = i18n.locale.split("-")[0] ?? "en";
  const { counters, pick } = useFieldCounters(onPick);
  const { text, setText, state, submit, retry, cooldownState } =
    useAddressSearch({ getBiasBox, lang, counters });
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const isPending = state.kind === "pending";
  const isCoolingDown = cooldownState === "waiting";
  return (
    <Stack gap={4}>
      <AddressSearchInput
        text={text}
        setText={setText}
        submit={submit}
        isPending={isPending}
        isInvalid={state.kind === "invalid"}
        isCoolingDown={isCoolingDown}
        searchButtonRef={searchButtonRef}
      />
      <AddressSearchStatus state={state} cooldownState={cooldownState} />
      {_canRetry(state) ? (
        <Button
          type="button"
          variant="default"
          size="xs"
          disabled={isCoolingDown}
          onClick={(event) => {
            const wasFocused = document.activeElement === event.currentTarget;
            // This button unmounts when a retry starts. Keep keyboard focus
            // inside the popover by handing it to Search.
            if (retry() && wasFocused) {
              searchButtonRef.current?.focus();
            }
          }}
        >
          {t`Try again`}
        </Button>
      ) : null}
      {state.kind === "success" && state.candidates.length > 0 ? (
        <AddressSearchResults
          candidates={state.candidates}
          previewAddress={previewAddress}
          onPick={pick}
        />
      ) : null}
    </Stack>
  );
}
