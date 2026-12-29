import { withNewMembers } from "@avandar/modules";
import type { UnknownModule } from "@avandar/modules";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Public type for with supabase client. */
export type WithSupabaseClient<M extends UnknownModule = UnknownModule> = M & {
  getDb: () => SupabaseClient<RegisteredSupabaseDatabase>;
};

/** With supabase client available to mixins callers. */
export function withSupabaseClient<
  TSupabaseClient extends SupabaseClient<RegisteredSupabaseDatabase>,
>(
  supabaseClient: TSupabaseClient,
): () => { members: { getDb: () => TSupabaseClient } } {
  return withNewMembers({
    getDb: () => {
      return supabaseClient;
    },
  });
}
