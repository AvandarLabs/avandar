import { Trans } from "@lingui/react/macro";
import { Button, Center, Stack, Text } from "@mantine/core";
import { LayoutMapping } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/LayoutMapping/LayoutMapping";
import { chooseShownLayout } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/mapStepSelection/mapStepSelection";
import { useCrosswalkSuggestionConsent } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useCrosswalkMeaningMatches/useCrosswalkMeaningMatches";
import type { CrosswalkStepProps } from "@/views/DataManagerApp/CrosswalkView/CrosswalkStepBody";
import type { ReactNode } from "react";

/**
 * Step 2, Map each dataset: the layout stub, the shown layout's mapping
 * table with Add a column under it, the selected column's side pane, and
 * the footer that skips, accepts suggestions, or confirms and moves on.
 * The shown layout's subtree is keyed by its id, so the selected column
 * starts over on every layout, while the answer to sending column names
 * for Suggest matches is kept above it. Pane edits only dispatch. They are
 * saved by the next footer action or layout change.
 */
export function MapLayoutsStep({
  flow,
  catalog,
}: Readonly<CrosswalkStepProps>): ReactNode {
  // Above the per-layout subtree, so one answer covers every layout.
  const suggestionConsent = useCrosswalkSuggestionConsent();
  const layout = chooseShownLayout(flow.state.draft, flow.layoutId);
  if (!layout) {
    return (
      <Center flex={1} p="xxl">
        <Stack align="center" gap="sm" maw={720}>
          <Text size="sm" c="dimmed">
            <Trans>Add the datasets to combine first.</Trans>
          </Text>
          <Button
            variant="default"
            onClick={() => {
              flow.goToStep("datasets");
            }}
          >
            <Trans>Choose datasets</Trans>
          </Button>
        </Stack>
      </Center>
    );
  }
  return (
    <LayoutMapping
      key={layout.id}
      flow={flow}
      context={catalog.context}
      layout={layout}
      suggestionConsent={suggestionConsent}
    />
  );
}
