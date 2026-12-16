import { formatFileSize } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type RefObject } from "react";
import { FILE_URL_MAX_BYTES } from "$/fileUrl/PastedFileUrl";
import { resolvePastedFileUrl } from "$/fileUrl/resolvePastedFileUrl/resolvePastedFileUrl";
import { requestFileFromUrl } from "@/clients/fileUrl/requestFileFromUrl";
import { fileUrlErrorMessage } from "@/views/DataManagerApp/DataImportView/ManualUploadView/fileUrlErrorMessage";
import type {
  FileUrlChoiceMember,
  FileUrlFailureReason,
} from "$/fileUrl/AcquiredPastedFile";

type Phase = "idle" | "fetching" | "choice";

/** What the upload page shows while a pasted link is downloading. */
export type FileUrlStatus = {
  fileName: string | undefined;
  sourceLabel: string;
};

type FileUrlImportState = {
  url: string;
  setUrl: (url: string) => void;
  phase: Phase;
  errorMessage: string | undefined;
  members: FileUrlChoiceMember[];
  status: FileUrlStatus | undefined;
  fieldRef: RefObject<HTMLInputElement | null>;
  submitUrl: () => void;
  chooseMember: (member: FileUrlChoiceMember) => void;
  returnToLink: () => void;
};

function _statusForUrl(value: string): FileUrlStatus | undefined {
  const resolved = resolvePastedFileUrl(value);
  if (resolved.kind === "refuse") {
    return undefined;
  }
  if (resolved.kind === "download") {
    return { fileName: resolved.fileName, sourceLabel: resolved.sourceLabel };
  }
  return { fileName: undefined, sourceLabel: resolved.sourceLabel };
}

type LoadFileUrlInput = {
  url: string;
  memberPath?: string;
  stayOnChoice: boolean;
  setPhase: (phase: Phase) => void;
  setError: (error: FileUrlFailureReason | undefined) => void;
  setMembers: (members: FileUrlChoiceMember[]) => void;
  onFileReady: (file: File) => void;
};

async function _loadFileUrl(input: LoadFileUrlInput): Promise<void> {
  input.setError(undefined);
  input.setPhase("fetching");
  try {
    const acquired = await requestFileFromUrl(
      input.memberPath === undefined
        ? { url: input.url }
        : { url: input.url, memberPath: input.memberPath },
    );
    if (acquired.outcome === "error") {
      input.setError(acquired.reason);
      input.setPhase(input.stayOnChoice ? "choice" : "idle");
      return;
    }
    if (acquired.outcome === "choice") {
      input.setMembers(acquired.members);
      input.setPhase("choice");
      return;
    }
    input.setPhase("idle");
    input.setMembers([]);
    input.onFileReady(
      new File([acquired.bytes as Uint8Array<ArrayBuffer>], acquired.fileName, {
        type: acquired.mediaType,
      }),
    );
  } catch {
    input.setError("unreachable");
    input.setPhase(input.stayOnChoice ? "choice" : "idle");
  }
}

function useFocusLinkFieldOnRequest({
  fieldRef,
  focusRequest,
  phase,
}: {
  fieldRef: RefObject<HTMLInputElement | null>;
  focusRequest: number;
  phase: Phase;
}): void {
  useEffect(
    function focusLinkField() {
      if (focusRequest === 0 || phase !== "idle") {
        return;
      }
      fieldRef.current?.focus();
      fieldRef.current?.select();
    },
    [fieldRef, focusRequest, phase],
  );
}

type CreateFileUrlActionsInput = {
  url: string;
  pendingUrl: string;
  setPendingUrl: (url: string) => void;
  setPhase: (phase: Phase) => void;
  setError: (error: FileUrlFailureReason | undefined) => void;
  setMembers: (members: FileUrlChoiceMember[]) => void;
  setFocusRequest: (updater: (request: number) => number) => void;
  onFileReady: (file: File) => void;
};

function _createFileUrlActions(
  input: CreateFileUrlActionsInput,
): Pick<FileUrlImportState, "submitUrl" | "chooseMember" | "returnToLink"> {
  const { setPhase, setError, setMembers, onFileReady } = input;
  return {
    submitUrl: () => {
      const trimmed = input.url.trim();
      const resolved = resolvePastedFileUrl(trimmed);
      if (resolved.kind === "refuse") {
        setError(resolved.reason);
        setPhase("idle");
        return;
      }
      input.setPendingUrl(trimmed);
      void _loadFileUrl({
        url: trimmed,
        stayOnChoice: false,
        setPhase,
        setError,
        setMembers,
        onFileReady,
      });
    },
    chooseMember: (member) => {
      void _loadFileUrl({
        url: member.url ?? input.pendingUrl,
        memberPath: member.url === undefined ? member.path : undefined,
        stayOnChoice: true,
        setPhase,
        setError,
        setMembers,
        onFileReady,
      });
    },
    returnToLink: () => {
      input.setFocusRequest((request) => {
        return request + 1;
      });
      setPhase("idle");
      setError(undefined);
      setMembers([]);
    },
  };
}

/**
 * Owns the pasted-link field on the upload page: the address, the download,
 * and the choice when a link holds more than one data file. A finished file
 * is handed to `onFileReady`, which is the same path a dropped file takes.
 */
export function useFileUrlImport(
  onFileReady: (file: File) => void,
): FileUrlImportState {
  const { i18n } = useLingui();
  const [url, setUrl] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<FileUrlFailureReason>();
  const [members, setMembers] = useState<FileUrlChoiceMember[]>([]);
  const [pendingUrl, setPendingUrl] = useState("");
  const fieldRef = useRef<HTMLInputElement>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const limitLabel = formatFileSize(FILE_URL_MAX_BYTES, {
    locale: i18n.locale,
  });

  useFocusLinkFieldOnRequest({ fieldRef, focusRequest, phase });
  const actions = _createFileUrlActions({
    url,
    pendingUrl,
    setPendingUrl,
    setPhase,
    setError,
    setMembers,
    setFocusRequest,
    onFileReady,
  });

  return {
    url,
    setUrl: (nextUrl) => {
      setUrl(nextUrl);
      setError(undefined);
    },
    phase,
    errorMessage:
      error === undefined
        ? undefined
        : fileUrlErrorMessage(i18n, error, limitLabel),
    members,
    status: phase === "fetching" ? _statusForUrl(pendingUrl) : undefined,
    fieldRef,
    ...actions,
  };
}
