import { DiscoveryBody } from "./DiscoveryBody/DiscoveryBody";
import { FixedOptionsBody } from "./FixedOptionsBody";
import { FreeTextBody } from "./FreeTextBody";
import type { ChatClarifyResponseShape } from "$/types/chat.types";
import type { ClarificationAnswerHandler } from "./ClarificationAnswerModule/ClarificationAnswer";
import type { DiscoveryResolver } from "@/components/ChatPanel/chatClarify.types";

type Props = {
  responseShape: ChatClarifyResponseShape;
  onAnswer: ClarificationAnswerHandler;
  resolveDiscovery?: DiscoveryResolver;
  onRequestDifferentDiscovery?: () => void;
  isRequestDifferentDiscoveryDisabled?: boolean;
  discoveryHeader?: React.ReactNode;
};

/** Renders the input control required by a clarification response shape. */
export function ClarificationCardBody(props: Readonly<Props>): React.ReactNode {
  const { responseShape, onAnswer } = props;
  switch (responseShape.kind) {
    case "free_text":
      return (
        <FreeTextBody
          placeholder={responseShape.placeholder}
          onSubmit={(text) => {
            return onAnswer({ answer: { kind: "custom", text } });
          }}
        />
      );
    case "fixed_options":
      return (
        <FixedOptionsBody
          options={responseShape.options}
          optionLabels={responseShape.optionLabels}
          multi={responseShape.multi}
          onSubmit={(answer) => {
            return onAnswer({ answer });
          }}
        />
      );
    case "discovery":
      return (
        <DiscoveryBody
          header={props.discoveryHeader}
          query={responseShape.query}
          column={responseShape.column}
          multi={responseShape.multi}
          candidateValues={responseShape.candidateValues}
          candidateGroups={responseShape.candidateGroups}
          resolveDiscovery={props.resolveDiscovery}
          onRequestDifferentDiscovery={props.onRequestDifferentDiscovery}
          isRequestDifferentDiscoveryDisabled={
            props.isRequestDifferentDiscoveryDisabled
          }
          onSubmit={onAnswer}
        />
      );
  }
}
