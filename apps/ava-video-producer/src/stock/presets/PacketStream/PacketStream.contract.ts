import { createStockTextLayoutContract } from "../../contracts/stockTextLayout/createStockTextLayoutContract";
import { makeLegacyContractFromDefinition } from "../legacy/makeLegacyContractFromDefinition";
import { getPacketStreamTextSlots } from "./getPacketStreamTextSlots";
import {
  packetStreamDefaultInput,
  packetStreamFixtures,
} from "./PacketStream.fixtures";
import {
  packetStreamMetadata,
  PACKET_STREAM_DEFAULT_TEXT_PATHS,
} from "./PacketStream.metadata";
import {
  packetStreamInputSchema,
  packetStreamStructuralInputSchema,
} from "./PacketStream.schema";
import type { StockContract } from "../../contracts/StockContract.types";

/** Versioned content, editor controls and valid complete bindings. */
export const packetStreamContract: StockContract<
  typeof packetStreamDefaultInput
> = makeLegacyContractFromDefinition({
  id: "packet-stream",
  inputSchema: packetStreamInputSchema,
  textLayout: createStockTextLayoutContract({
    structuralSchema: packetStreamStructuralInputSchema,
    isRenderDriven: true,
    getSlots: getPacketStreamTextSlots,
  }),
  defaultInput: packetStreamDefaultInput,
  fixtures: packetStreamFixtures,
  metadata: packetStreamMetadata,
  defaultTextPaths: PACKET_STREAM_DEFAULT_TEXT_PATHS,
  semanticRules: [],
});
