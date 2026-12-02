import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import type { ReactNode } from "react";

/** Helper note explaining bidirectional matching inside `CodeListEditor`. */
export function PairsWorkBothWaysNote(): ReactNode {
  return (
    <Text size="sm" c="dimmed" maw="70ch">
      <Trans>
        Pairs work both ways. Applying this list to a column of source values
        turns them into target values, and applying it to a column of target
        values turns them into source values. Matching ignores capitalization
        and extra spaces, and also accepts the other spellings listed beside
        each target value.
      </Trans>
    </Text>
  );
}
