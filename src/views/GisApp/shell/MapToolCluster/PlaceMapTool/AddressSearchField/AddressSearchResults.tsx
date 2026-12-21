import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text, UnstyledButton } from "@mantine/core";
import { useId, useLayoutEffect, useRef, useState } from "react";
import css from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults.module.css";
import { GeoapifyAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/GeoapifyAttribution";
import { OpenStreetMapAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/OpenStreetMapAttribution";
import type {
  AddressPreview,
  PlaceToolController,
} from "@/views/GisApp/places/PlaceTool.types";
import type { I18n } from "@lingui/core";
import type {
  GeocodeCandidate,
  GeocodePrecision,
} from "@sbfn/geocode/GeocoderProvider.types";
import type { HTMLAttributes, ReactNode } from "react";

type Props = {
  candidates: readonly GeocodeCandidate[];
  previewAddress: PlaceToolController["previewAddress"];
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

type PreviewOwner = "hovered" | "focused";
type PreviewOwnership = Partial<Record<PreviewOwner, number>> & {
  active?: { ordinal: number; handle: AddressPreview };
};
type PreviewActions = {
  claim: (owner: PreviewOwner, ordinal: number) => void;
  release: (owner: PreviewOwner, ordinal: number) => void;
  show: (ordinal: number) => void;
  clear: () => void;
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

type RowProps = {
  candidate: GeocodeCandidate;
  ordinal: number;
  hasDuplicateLabel: boolean;
  isOutsideView: boolean;
  actions: PreviewActions;
  onPick: Props["onPick"];
  id: string;
  i18n: I18n;
};

function _getPreviewHandlers({
  ordinal,
  actions,
}: Pick<RowProps, "ordinal" | "actions">): HTMLAttributes<HTMLLIElement> {
  return {
    onPointerEnter: (event) => {
      if (event.pointerType !== "touch") {
        actions.claim("hovered", ordinal);
      }
    },
    onPointerLeave: (event) => {
      if (event.pointerType !== "touch") {
        actions.release("hovered", ordinal);
      }
    },
    onFocus: () => {
      actions.claim("focused", ordinal);
    },
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        actions.release("focused", ordinal);
      }
    },
  };
}

function _renderResultButton({
  candidate,
  ordinal,
  hasDuplicateLabel,
  actions,
  onPick,
  id,
  i18n,
}: RowProps): ReactNode {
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

function _renderResultRow(props: RowProps): ReactNode {
  const { candidate, ordinal, actions, id, i18n, isOutsideView } = props;
  const outsideId = `${id}-outside`;
  return (
    <li
      key={`${ordinal}-${candidate.label}-${candidate.latitude}-${candidate.longitude}`}
      className={css.addressSearchResultRow}
      {..._getPreviewHandlers(props)}
    >
      {_renderResultButton(props)}
      <Group justify="space-between" gap={2} px="xs" wrap="wrap">
        {isOutsideView ? (
          <Text id={outsideId} c="dimmed" size="xs" aria-live="polite">
            {i18n._(msg`Outside the current map view`)}
          </Text>
        ) : null}
        <Button
          type="button"
          size="compact-xs"
          variant="subtle"
          aria-label={i18n._(msg`Show on map, match ${ordinal}`)}
          aria-describedby={isOutsideView ? outsideId : undefined}
          className={css.showOnMap}
          onClick={() => {
            actions.show(ordinal);
          }}
        >
          {i18n._(msg`Show on map`)}
        </Button>
      </Group>
    </li>
  );
}

/** Displays and previews address matches alongside their required credits. */
export function AddressSearchResults({
  candidates,
  previewAddress,
  onPick,
}: Props): ReactNode {
  const { t, i18n } = useLingui();
  const listId = useId();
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
          return _renderResultRow({
            candidate,
            ordinal: index + 1,
            id: `${listId}-${index}`,
            i18n,
            hasDuplicateLabel: candidates.some((other, otherIndex) => {
              return otherIndex !== index && other.label === candidate.label;
            }),
            isOutsideView: outsideOrdinal === index + 1,
            actions,
            onPick,
          });
        })}
      </ul>
      <Group gap="xs">
        <GeoapifyAttribution />
        <OpenStreetMapAttribution />
      </Group>
    </Stack>
  );
}
