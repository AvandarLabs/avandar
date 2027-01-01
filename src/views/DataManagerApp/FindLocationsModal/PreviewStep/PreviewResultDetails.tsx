import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { match } from "ts-pattern";
import { useMatchQualityLabels } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/useMatchQualityLabels";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/buildPreviewResult/buildPreviewResult";

type Props = Readonly<{ result: PreviewResult }>;

/** The match quality and the matched place, or why there is no pin. */
export function PreviewResultDetails({ result }: Props): JSX.Element {
  const { t } = useLingui();
  const qualityLabels = useMatchQualityLabels();
  if (result.kind === "matched") {
    return (
      <>
        <Text size="xs" fw={500}>
          {qualityLabels[result.precision]}
        </Text>
        <Text size="xs" c="dimmed">
          {result.label}
        </Text>
      </>
    );
  }
  const reason = match(result.kind)
    .with("needsWiderArea", () => {
      return t`Not found exactly. The run will try the wider area.`;
    })
    .with("notFound", () => {
      return t`No match found`;
    })
    .with("tooLong", () => {
      return t`Too long to preview. The run can still look it up.`;
    })
    .with("lookupFailed", () => {
      return t`Could not be looked up right now. The run can still look it up.`;
    })
    .exhaustive();
  return (
    <Text size="xs" c="dimmed">
      {reason}
    </Text>
  );
}
