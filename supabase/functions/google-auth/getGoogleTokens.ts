import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { getGoogleAuthClient } from "@sbfn/_shared/getGoogleAuthClient.ts";
import { BAD_GATEWAY } from "@sbfn/_shared/httpCodes.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { DBGoogleToken } from "@sbfn/_shared/types/models.types.ts";

// tokens within this many ms of expiry will be refreshed
const TOKEN_REFRESH_THRESHOLD = 5 * 60 * 1000; // 5 minutes

async function _refreshSingleGoogleToken(
  dbToken: DBGoogleToken,
): Promise<DBGoogleToken> {
  try {
    const googleAuthClient = getGoogleAuthClient(dbToken);
    const { credentials } = await googleAuthClient.refreshAccessToken();

    if (!credentials.access_token) {
      throw new AvaHTTPError(
        "Did not receive an access token from Google",
        BAD_GATEWAY,
      );
    }
    if (!credentials.refresh_token) {
      throw new AvaHTTPError(
        "Did not receive a refresh token from Google",
        BAD_GATEWAY,
      );
    }
    if (!credentials.expiry_date) {
      throw new Error("Did not receive an expiry date from Google");
    }

    return {
      ...dbToken,
      id: dbToken.id,
      expiry_date: new Date(credentials.expiry_date).toISOString(),
      access_token: credentials.access_token,
      refresh_token: credentials.refresh_token,
    };
  } catch (error) {
    console.error(error);
    console.log("Returning the original token instead.");
    return dbToken;
  }
}

/** Loads a user's Google OAuth tokens, refreshing any near expiry. */
export async function getGoogleTokens({
  supabaseClient,
  userId,
}: {
  supabaseClient: AvaSupabaseClient;
  userId: string;
}): Promise<DBGoogleToken[]> {
  const { data: tokens } = await supabaseClient
    .from("tokens__google")
    .select("*")
    .eq("user_id", userId)
    .throwOnError();

  const validTokens: DBGoogleToken[] = [];
  const tokensNeedingRefresh: DBGoogleToken[] = [];
  tokens.forEach((token) => {
    const expiryDate = new Date(token.expiry_date);
    const isExpired =
      expiryDate < new Date(Date.now() + TOKEN_REFRESH_THRESHOLD);
    if (isExpired) {
      tokensNeedingRefresh.push(token);
    } else {
      validTokens.push(token);
    }
  });

  const dbTokensToUpdate = await Promise.all(
    tokensNeedingRefresh.map(_refreshSingleGoogleToken),
  );

  const { data: refreshedTokens } = await supabaseClient
    .from("tokens__google")
    .upsert(dbTokensToUpdate)
    .select()
    .throwOnError();

  return [...validTokens, ...refreshedTokens];
}
