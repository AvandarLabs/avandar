import { useLingui } from "@lingui/react/macro";
import { Group, Stack, Text } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { GeoapifyAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/GeoapifyAttribution";
import { OpenStreetMapAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/OpenStreetMapAttribution";
import { AddressSearchResultRow } from "./AddressSearchResultRow/AddressSearchResultRow";
import css from "./AddressSearchResults.module.css";
import type {
  PreviewActions,
  PreviewOwner,
} from "./AddressSearchResults.types";
import type {
  AddressPreview,
  PlaceToolController,
} from "@/views/GisApp/places/PlaceTool.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { ReactNode } from "react";

type Props = {
  candidates: readonly GeocodeCandidate[];
  previewAddress: PlaceToolController["previewAddress"];
  onPick: (candidate: GeocodeCandidate) => void;
};

function _addressKey(candidate: GeocodeCandidate): string | undefined {
  const { street, houseNumber, locality } = candidate;
  if (street && houseNumber && locality) {
    return JSON.stringify(
      [street, houseNumber, locality].map((component) => {
        return component
          .normalize("NFC")
          .trim()
          .replace(/\s+/gu, " ")
          .toLowerCase();
      }),
    );
  }
  return undefined;
}

function _hasAmbiguousAddresses(
  candidates: readonly GeocodeCandidate[],
): boolean {
  return candidates.some((candidate, index) => {
    const key = _addressKey(candidate);
    return (
      key !== undefined &&
      candidates.slice(index + 1).some((other) => {
        return (
          _addressKey(other) === key &&
          (candidate.latitude !== other.latitude ||
            candidate.longitude !== other.longitude)
        );
      })
    );
  });
}

type PreviewOwnership = Partial<Record<PreviewOwner, number>> & {
  active?: { ordinal: number; handle: AddressPreview };
};

function _clearPreview(ownership: PreviewOwnership): void {
  const active = ownership.active;
  ownership.active = undefined;
  active?.handle.clear();
}

type PreviewActionOptions = Pick<Props, "candidates" | "previewAddress"> & {
  ownership: PreviewOwnership;
  setOutsideOrdinal: (ordinal: number | undefined) => void;
  getAvoidElement: () => Element | undefined;
};

function _activatePreview({
  options,
  ordinal,
}: {
  options: PreviewActionOptions;
  ordinal: number;
}): AddressPreview {
  const {
    ownership,
    candidates,
    previewAddress,
    setOutsideOrdinal,
    getAvoidElement,
  } = options;
  if (ownership.active?.ordinal !== ordinal) {
    _clearPreview(ownership);
    let hasAttached = false;
    const handle = previewAddress(candidates[ordinal - 1]!, ordinal, {
      avoidElement: getAvoidElement(),
      onViewChange: (inView) => {
        if (hasAttached && ownership.active?.handle === handle) {
          setOutsideOrdinal(inView ? undefined : ordinal);
        }
      },
    });
    ownership.active = { ordinal, handle };
    hasAttached = true;
    setOutsideOrdinal(handle.inView ? undefined : ordinal);
  }
  return ownership.active.handle;
}

function _createPreviewActions(options: PreviewActionOptions): PreviewActions {
  const { ownership, setOutsideOrdinal } = options;
  const clear = () => {
    _clearPreview(ownership);
    setOutsideOrdinal(undefined);
  };
  const activate = (ordinal: number) => {
    return _activatePreview({ options, ordinal });
  };
  return {
    claim: (owner, ordinal) => {
      ownership[owner] = ordinal;
      activate(ordinal);
    },
    release: (owner, ordinal) => {
      if (ownership[owner] !== ordinal) {
        return;
      }
      ownership[owner] = undefined;
      if (ownership.active?.ordinal === ordinal) {
        const fallback = ownership.focused ?? ownership.hovered;
        if (fallback === undefined) {
          clear();
        } else {
          activate(fallback);
        }
      }
    },
    show: (ordinal) => {
      activate(ordinal).show();
    },
    clear,
  };
}

function usePreviewActions({
  candidates,
  previewAddress,
}: Pick<Props, "candidates" | "previewAddress">) {
  const ownership = useRef<PreviewOwnership>({});
  const listRef = useRef<HTMLUListElement>(null);
  const [outside, setOutside] = useState<{
    candidates: Props["candidates"];
    ordinal: number;
  }>();
  useLayoutEffect(
    function clearInvalidatedPreview() {
      const owners = ownership.current;
      return () => {
        _clearPreview(owners);
        owners.hovered = undefined;
        owners.focused = undefined;
      };
    },
    [candidates],
  );
  const actions = _createPreviewActions({
    ownership: ownership.current,
    candidates,
    previewAddress,
    getAvoidElement: () => {
      return listRef.current?.closest('[role="dialog"]') ?? undefined;
    },
    setOutsideOrdinal: (ordinal) => {
      setOutside(ordinal === undefined ? undefined : { candidates, ordinal });
    },
  });
  return {
    actions,
    listRef,
    outsideOrdinal:
      outside?.candidates === candidates ? outside.ordinal : undefined,
  };
}

/** Displays and previews address matches alongside their required credits. */
export function AddressSearchResults({
  candidates,
  previewAddress,
  onPick,
}: Props): ReactNode {
  const { t } = useLingui();
  const { actions, outsideOrdinal, listRef } = usePreviewActions({
    candidates,
    previewAddress,
  });
  return (
    <Stack gap={2}>
      {_hasAmbiguousAddresses(candidates) ? (
        <Text
          size="xs"
          c="dimmed"
        >{t`Some matches have the same address at different locations. Compare their map pins before choosing.`}</Text>
      ) : null}
      <ul ref={listRef} className={css.addressSearchResultList} role="list">
        {candidates.map((candidate, index) => {
          const ordinal = index + 1;
          return (
            <AddressSearchResultRow
              key={`${ordinal}-${candidate.label}-${candidate.latitude}-${candidate.longitude}`}
              candidate={candidate}
              ordinal={ordinal}
              hasDuplicateLabel={candidates.some((other, otherIndex) => {
                return otherIndex !== index && other.label === candidate.label;
              })}
              isOutsideView={outsideOrdinal === ordinal}
              actions={actions}
              onPick={onPick}
            />
          );
        })}
      </ul>
      <Group gap="xs">
        <GeoapifyAttribution />
        <OpenStreetMapAttribution />
      </Group>
    </Stack>
  );
}
