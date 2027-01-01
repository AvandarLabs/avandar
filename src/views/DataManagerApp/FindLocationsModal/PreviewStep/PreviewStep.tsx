import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";
import { PreviewMatches } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMatches";
import { GeoapifyAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/GeoapifyAttribution";
import { OpenStreetMapAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/OpenStreetMapAttribution";
import type { PreviewLookupsState } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";

type Props = Readonly<{
  /**
   * From `usePreviewLookups`, called by the component that shows the pages,
   * so leaving this page and coming back looks nothing up again.
   */
  lookups: PreviewLookupsState;

  /** Returns to the address choice, where a wrong match is fixed. */
  onBack: () => void;
  onNext: () => void;
}>;

/**
 * Page 3 of Find locations: the first five addresses, each with its match
 * and quality, and pinned on a small map. A wrong match here is the cue to
 * go back and change the columns or the country.
 */
export function PreviewStep({ lookups, onBack, onNext }: Props): JSX.Element {
  const { t } = useLingui();
  const canGoOn = lookups.status === "ready" || lookups.status === "failed";
  return (
    <Stack gap="md">
      <FindLocationsStepHeading>
        {t`Preview the matches`}
      </FindLocationsStepHeading>
      <Text size="sm" c="dimmed">
        {t`These are the first addresses as the run will look them up. If a match looks wrong, go back and change the columns or the country.`}
      </Text>
      <PreviewMatches lookups={lookups} />
      <Group gap="md">
        <GeoapifyAttribution />
        <OpenStreetMapAttribution />
      </Group>
      <FindLocationsFooter onBack={onBack}>
        <Button disabled={!canGoOn} onClick={onNext}>
          {t`Next`}
        </Button>
      </FindLocationsFooter>
    </Stack>
  );
}
