import type { z } from "zod";
import type { DataQuestion } from "./DataQuestion.ts";

/** Plain-words query choices saved for a data gadget. */
export type DataQuestionT = z.infer<typeof DataQuestion.Schema>;
