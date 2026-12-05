import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useState } from "react";
import { parseMapGoToQuery } from "@/views/GisApp/tools/parseMapGoToQuery/parseMapGoToQuery";
import type { PlaceCoordinate } from "@/clients/places/places.types";
import type { ReactNode } from "react";

type Props = {
  onPlacePicked: (coordinate: PlaceCoordinate) => void;
};

/** Typed "latitude, longitude" input; Enter uses it as the location. */
export function PlaceCoordinateField({
  onPlacePicked,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [coordinateText, setCoordinateText] = useState("");
  const [coordinateError, setCoordinateError] = useState<string | undefined>();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseMapGoToQuery(coordinateText);
        if (parsed.type === "coordinate") {
          onPlacePicked({
            latitude: parsed.latitude,
            longitude: parsed.longitude,
          });
          return;
        }
        setCoordinateError(
          parsed.type === "invalid" && parsed.reason === "outOfRange"
            ? t`That coordinate is out of range.`
            : t`Type a latitude and longitude, like 40.7603, -73.9885.`,
        );
      }}
    >
      <TextInput
        size="xs"
        label={t`Latitude and longitude`}
        description={t`Press Enter to use it.`}
        value={coordinateText}
        error={coordinateError}
        onChange={(event) => {
          setCoordinateText(event.currentTarget.value);
          setCoordinateError(undefined);
        }}
      />
    </form>
  );
}
