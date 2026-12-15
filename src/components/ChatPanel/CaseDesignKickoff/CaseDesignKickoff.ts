/**
 * Hidden first user turn that starts a Case Manager design session so the
 * assistant can speak first. The visible transcript should not include this.
 */
export const CaseDesignKickoff = {
  /** Content exposed by `CaseDesignKickoff`. */
  CONTENT: "[Begin case type design]",
  /** Metadata exposed by `CaseDesignKickoff`. */
  metadata: {
    custom: {
      isCaseDesignKickoff: true,
    },
  } as const,

  /** Checks whether internal applies. */
  isInternal: (
    messageMetadata: Readonly<{ custom?: Record<string, unknown> }> | undefined,
  ): boolean => {
    return messageMetadata?.custom?.isCaseDesignKickoff === true;
  },

  /** Checks whether kickoff content applies. */
  isKickoffContent: (content: string): boolean => {
    return content === CaseDesignKickoff.CONTENT;
  },
};
