import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useStartCaseDesign } from "@/views/OntologyDesignerApp/useStartCaseDesign";
import type { ReactNode } from "react";

/**
 * Opens chat in the case-type designer session. It is disabled while the
 * chats on this device load, because there is no session to start before
 * that. Renders nothing for a user who cannot create case types.
 */
export function NewCaseTypeButton(): ReactNode {
  const startCaseDesign = useStartCaseDesign();
  const canCreateCaseType = useHasPermission(
    "case_types__can_create_case_type",
  );

  if (!canCreateCaseType) {
    return null;
  }

  return (
    <Button
      leftSection={<IconPlus size={18} aria-hidden />}
      disabled={!startCaseDesign}
      onClick={startCaseDesign}
      size="compact-sm"
      variant="light"
    >
      <Trans>New case type</Trans>
    </Button>
  );
}
