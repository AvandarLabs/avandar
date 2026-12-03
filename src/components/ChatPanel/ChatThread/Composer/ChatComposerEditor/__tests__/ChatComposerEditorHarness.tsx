import { AssistantRuntimeProvider, useLocalRuntime } from "@assistant-ui/react";
import { useRef } from "react";
import { ChatComposerEditor } from "../ChatComposerEditor";
import { DATA_PLACEHOLDER } from "./ChatComposerEditor.fixtures";
import type { ChatModelAdapter } from "@assistant-ui/react";
import type { MutableRefObject, ReactNode } from "react";

type HarnessProps = {
  adapter: ChatModelAdapter;
  placeholder?: string;
  disabled?: boolean;
  inputRef?: MutableRefObject<HTMLElement | null>;
};

/** Renders `ChatComposerEditor` inside a local AssistantRuntimeProvider. */
export function ChatComposerEditorHarness(props: HarnessProps): ReactNode {
  const runtime = useLocalRuntime(props.adapter);
  const fallbackRef = useRef<HTMLElement | null>(null);
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatComposerEditor
        placeholder={props.placeholder ?? DATA_PLACEHOLDER}
        disabled={props.disabled ?? false}
        inputRef={props.inputRef ?? fallbackRef}
        actions={<span>Offline mode</span>}
      />
    </AssistantRuntimeProvider>
  );
}
