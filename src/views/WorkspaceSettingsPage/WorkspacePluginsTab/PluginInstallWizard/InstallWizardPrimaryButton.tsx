import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import type { PluginInstaller } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginInstallWizard/useInstallPlugin";
import type { InstallWizardState } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginInstallWizard/useInstallWizardState";

type Props = Readonly<{
  wizard: InstallWizardState;
  installer: PluginInstaller;
  canGoNext: boolean;
  isImportingContent: boolean;
  onInstall: () => void;
  onClose: () => void;
}>;

/** Renders the Next, Install, or Done primary action button for the wizard. */
export function InstallWizardPrimaryButton({
  wizard,
  installer,
  canGoNext,
  isImportingContent,
  onInstall,
  onClose,
}: Props): JSX.Element {
  const { t } = useLingui();
  if (wizard.page.step !== "confirm") {
    return (
      <Button disabled={!canGoNext} onClick={wizard.goToNextPage}>
        {t`Next`}
      </Button>
    );
  }
  if (installer.installation !== undefined) {
    return (
      <Button disabled={isImportingContent} onClick={onClose}>
        {t`Done`}
      </Button>
    );
  }
  return (
    <Button loading={installer.isInstalling} onClick={onInstall}>
      {t`Install`}
    </Button>
  );
}
