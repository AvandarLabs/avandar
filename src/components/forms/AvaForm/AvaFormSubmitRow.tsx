import { Trans } from "@lingui/react/macro";
import { Box, Button, Flex } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  buttonAlignment?: "right" | "left";
  submitIsLoading?: boolean;
  isSubmitDisabled?: boolean;
};

/** Aligned submit button row for `AvaForm`. */
export function AvaFormSubmitRow({
  buttonAlignment,
  submitIsLoading,
  isSubmitDisabled,
}: Readonly<Props>): ReactNode {
  return (
    <Box mt="sm">
      <Flex justify={buttonAlignment === "left" ? "flex-start" : "flex-end"}>
        <Button
          loading={submitIsLoading}
          disabled={isSubmitDisabled}
          type="submit"
        >
          <Trans>Submit</Trans>
        </Button>
      </Flex>
    </Box>
  );
}
