import { z } from "zod";
import { DataPageBlockFields } from "$/agent/dataPageBlocks/DataPageBlockFields";
import type { ChatGeneratedDataPageBlock } from "$/types/chat.types";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";

const CandidateSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  chartCount: z.number().int().nonnegative().optional(),
  updatedAt: z.string().optional(),
});

const AgentDataPageBlockSchema = z.object({
  version: z.literal(1),
  cardId: z.string().trim().min(1).max(128),
  block: z.unknown(),
  candidates: z.array(CandidateSchema).min(1),
});

/**
 * A block the agent proposed for a data page that is not open in the
 * editor, as the chat thread stores it. Its status (confirmed, cancelled,
 * failed) is kept in `AgentDataPageCardStore`, since a stored message
 * part never changes.
 */
export type AgentDataPageBlockData = Omit<
  z.infer<typeof AgentDataPageBlockSchema>,
  "block" | "candidates"
> & {
  block: ChatGeneratedDataPageBlock;
  candidates: readonly AgentDataPageCandidate[];
};

/** The assistant-ui `data` part name the chat renders cards by. */
const PART_NAME = "agent-data-page-block";

/** Creates, stores, and reads the agent's data page cards in the chat. */
export const AgentDataPageBlock = {
  /** Part name exposed by `AgentDataPageBlock`. */
  PART_NAME,

  /** A new card with its own id. */
  create: (
    options: Readonly<{
      block: ChatGeneratedDataPageBlock;
      candidates: readonly AgentDataPageCandidate[];
    }>,
  ): AgentDataPageBlockData => {
    return { version: 1, cardId: crypto.randomUUID(), ...options };
  },

  /** The message part that carries a card in an assistant reply. */
  toDataPart: (
    card: AgentDataPageBlockData,
  ): { type: "data"; name: string; data: AgentDataPageBlockData } => {
    return { type: "data", name: PART_NAME, data: card };
  },

  /** Reads stored data, or undefined when it is not a valid card. */
  parse: (value: unknown): AgentDataPageBlockData | undefined => {
    const parsed = AgentDataPageBlockSchema.safeParse(value);
    if (!parsed.success) {
      return undefined;
    }
    const block = DataPageBlockFields.parseDataPageBlockFields(
      parsed.data.block,
    );
    return block.kind === "valid"
      ? { ...parsed.data, block: block.block }
      : undefined;
  },
};
