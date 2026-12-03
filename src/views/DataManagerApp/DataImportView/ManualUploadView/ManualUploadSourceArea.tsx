import { FileUrlChoice } from "@/views/DataManagerApp/DataImportView/ManualUploadView/FileUrlChoice/FileUrlChoice";
import { ManualUploadDropAndUrl } from "@/views/DataManagerApp/DataImportView/ManualUploadView/ManualUploadDropAndUrl";
import { UploadedFileBar } from "@/views/DataManagerApp/DataImportView/ManualUploadView/UploadedFileBar/UploadedFileBar";
import type { ManualUploadDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { useFileUrlImport } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useFileUrlImport/useFileUrlImport";
import type { ManualUploadParse } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useManualUploadParse/useManualUploadParse";
import type { ReactNode } from "react";

type Props = {
  manualUpload: ManualUploadParse;
  fileUrl: ReturnType<typeof useFileUrlImport>;
  uploadedFile: File | undefined;
  dataSourceMetadata: ManualUploadDataSourceMetadata | undefined;
  hasParsedFile: boolean;
  isAcquiring: boolean;
};

/** Upload dropzone, URL choice, or collapsed uploaded-file summary bar. */
export function ManualUploadSourceArea(props: Props): ReactNode {
  const { manualUpload, fileUrl, uploadedFile, dataSourceMetadata } = props;
  if (props.hasParsedFile && uploadedFile && dataSourceMetadata) {
    return (
      <UploadedFileBar
        file={uploadedFile}
        sourceType={dataSourceMetadata.sourceType}
        isBusy={props.isAcquiring}
        onReplace={manualUpload.onFileSubmit}
        onUseLink={() => {
          manualUpload.clearParsedFile();
          fileUrl.returnToLink();
        }}
      />
    );
  }
  if (fileUrl.members.length > 0) {
    return (
      <FileUrlChoice
        members={fileUrl.members}
        errorMessage={fileUrl.errorMessage}
        isBusy={fileUrl.phase === "fetching"}
        onChoose={fileUrl.chooseMember}
        onUseDifferentLink={fileUrl.returnToLink}
      />
    );
  }
  return (
    <ManualUploadDropAndUrl
      fileUrl={fileUrl}
      isAcquiring={props.isAcquiring}
      onFileSubmit={manualUpload.onFileSubmit}
    />
  );
}
