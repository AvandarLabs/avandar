/** Zero-import `AvaSupabase` mock factory for Vitest `vi.mock` factories. */
export function createMockAvaSupabase(): {
  db: () => {
    auth: { getSession: () => Promise<{ data: { session: null } }> };
  };
  getEdgeFunctionsURL: () => string;
} {
  return {
    db: () => {
      return {
        auth: {
          getSession: async () => {
            return { data: { session: null } };
          },
        },
      };
    },
    getEdgeFunctionsURL: () => {
      return "https://example.test";
    },
  };
}
