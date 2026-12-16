import { getCurrentUrl, navigateToExternalUrl } from "@avandar/browser-utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { IconBrandGoogleDrive } from "@tabler/icons-react";
import { useCallback } from "react";
import { APIClient } from "@/clients/APIClient";
import { useGooglePicker } from "@/hooks/ui/useGooglePicker/useGooglePicker";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { ConnectorRow } from "@/views/DataManagerApp/DataImportView/ConnectorRow/ConnectorRow";
import { GoogleSheetsConnectorAction } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/GoogleSheetsConnectorRow/GoogleSheetsConnectorAction";
import type { GoogleToken } from "@/lib/hooks/useGooglePickerAPI";
import type {
  GPicker,
  GPickerDocumentObject,
  GPickerResponseObject,
} from "@/lib/types/google-picker";
import type { ReactNode } from "react";

type Props = {
  onGoogleSheetPicked: (params: {
    document: GPickerDocumentObject;
    googleAccount: GoogleToken;
  }) => void;
  onPickerCancel: () => void;
};

function _openGooglePicker(params: {
  picker: GPicker | undefined;
  onUnavailable: () => void;
}): void {
  if (!params.picker) {
    Logger.error("Google Picker was not built; Pick has nothing to open", {
      hasGapi: typeof window.gapi !== "undefined",
      hasPickerNamespace: typeof window.google?.picker !== "undefined",
      pickerBuilderType: typeof window.google?.picker?.PickerBuilder,
    });
    params.onUnavailable();
    return;
  }
  params.picker.setVisible(true);
}

function useGoogleSheetsConnect(): () => void {
  const { t } = useLingui();
  const connect = async (): Promise<void> => {
    try {
      const { authorizeURL } = await APIClient.get({
        queryParams: { redirectURL: getCurrentUrl() },
        route: "google-auth/auth-url",
      });
      navigateToExternalUrl(authorizeURL);
    } catch (error) {
      Logger.error(error, { devMsg: "Error while fetching Google auth URL" });
      notifyError(
        t`Google authentication error`,
        t`There was an error while trying to authenticate with Google Sheets.`,
      );
    }
  };
  return () => {
    void connect();
  };
}

type UseGoogleSheetsAuthAndPickerResult = {
  picker: GPicker | undefined;
  selectedGoogleAccount: GoogleToken | undefined;
  isLoadingAction: boolean;
  isGoogleAuthenticated: boolean;
  notifyPickerCouldNotOpen: () => void;
  onConnect: () => void;
};

function useGoogleSheetsAuthAndPicker({
  onGoogleSheetPicked,
  onPickerCancel,
}: Props): UseGoogleSheetsAuthAndPickerResult {
  const { t } = useLingui();
  const onConnect = useGoogleSheetsConnect();
  const notifyPickerCouldNotOpen = useCallback(() => {
    notifyError({
      title: t`Google Picker error`,
      message: t`The Google file picker could not be opened. Please try again.`,
    });
  }, [t]);
  const onPickerError = useCallback(
    (response: GPickerResponseObject) => {
      Logger.error("The Google Picker reported an error", { response });
      notifyPickerCouldNotOpen();
    },
    [notifyPickerCouldNotOpen],
  );
  const pickerState = useGooglePicker({
    onGoogleSheetPicked,
    onCancel: onPickerCancel,
    onError: onPickerError,
  });
  const isPreparingPicker =
    pickerState.isGoogleAuthenticated &&
    !pickerState.picker &&
    (pickerState.isLoadingAPI || !pickerState.selectedGoogleAccount);

  return {
    picker: pickerState.picker,
    selectedGoogleAccount: pickerState.selectedGoogleAccount,
    isLoadingAction: pickerState.isLoadingGoogleAuthState || isPreparingPicker,
    isGoogleAuthenticated: pickerState.isGoogleAuthenticated,
    notifyPickerCouldNotOpen,
    onConnect,
  };
}

/** Connector row managing Google Sheets auth status and Drive file picker. */
export function GoogleSheetsConnectorRow(props: Props): ReactNode {
  const auth = useGoogleSheetsAuthAndPicker(props);
  const connectorStatus = auth.isGoogleAuthenticated ? (
    auth.selectedGoogleAccount ? (
      <Trans>Connected as {auth.selectedGoogleAccount.google_email}</Trans>
    ) : (
      <Trans>Connected</Trans>
    )
  ) : (
    <Trans>Import one tab of a spreadsheet in your Google Drive</Trans>
  );

  return (
    <ConnectorRow
      icon={<IconBrandGoogleDrive size={20} stroke={1.6} aria-hidden />}
      name={<Trans>Google Sheets</Trans>}
      status={connectorStatus}
      action={
        <GoogleSheetsConnectorAction
          isLoading={auth.isLoadingAction}
          isAuthenticated={auth.isGoogleAuthenticated}
          onConnect={auth.onConnect}
          onPickSheet={() => {
            _openGooglePicker({
              picker: auth.picker,
              onUnavailable: auth.notifyPickerCouldNotOpen,
            });
          }}
        />
      }
    />
  );
}
