import type { Model } from "@avandar/models";

type ModelType = "ChatModelOption";

/** Public type for chat model license tier. */
export type ChatModelLicenseTier = "open" | "proprietary";

/** A chat-capable cloud model from our hardcoded catalog. */
export type ChatModelOptionRead = Model.Base<
  ModelType,
  {
    id: string;
    name: string;
    pickerLabel: string;
    description?: string;
    supportsTools: boolean;
    licenseTier: ChatModelLicenseTier;
    provider: string;
  }
>;

/** Public type for chat model option group. */
export type ChatModelOptionGroup = {
  group: string;
  models: ChatModelOptionRead[];
};

/** Public type for chat model option model. */
export type ChatModelOptionModel = {
  Read: ChatModelOptionRead;
};
