import { Trans } from "@lingui/react/macro";
import { Alert, Anchor, Code, Stack, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconAlertCircle } from "@tabler/icons-react";
import { QueryErrorKind } from "@/lib/sql/QueryErrorKind/QueryErrorKind";
import { useQueryErrorExplanation } from "@/views/DataExplorerApp/useQueryErrorExplanation/useQueryErrorExplanation";
import type { ReactNode } from "react";

type Props = {
  error: string;
  queryPreview: string;
};

/** Plain-language alert with collapsible SQL details for a failed lookup. */
export function DiscoveryErrorAlert({
  error,
  queryPreview,
}: Readonly<Props>): ReactNode {
  const [isDetailsOpen, { toggle: toggleDetails }] = useDisclosure(false);
  const explanation = useQueryErrorExplanation(error);

  return (
    <Alert
      icon={<IconAlertCircle size={14} />}
      color="red"
      variant="light"
      radius="sm"
      p="xs"
    >
      <Text size="xs">{explanation}</Text>
      <Anchor
        component="button"
        type="button"
        size="xs"
        aria-expanded={isDetailsOpen}
        onClick={toggleDetails}
      >
        {isDetailsOpen ? (
          <Trans>Hide details</Trans>
        ) : (
          <Trans>Show details</Trans>
        )}
      </Anchor>
      {isDetailsOpen ? (
        <Stack gap={4} mt={4}>
          <Code block fz="xs">
            {QueryErrorKind.toTechnicalDetails(error)}
          </Code>
          <Code block fz="xs">
            {queryPreview}
          </Code>
        </Stack>
      ) : null}
    </Alert>
  );
}
