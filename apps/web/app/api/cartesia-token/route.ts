import { TokenResponse } from "@repo/schema";
import { CARTESIA_VERSION } from "@/lib/cartesia-config";

/** Swaps the secret API key for a short-lived token the browser can use. */
export async function POST(): Promise<Response> {
  // Anyone who can call this route can spend our credits, so it stays
  // local-only until rate limiting exists.
  if (process.env.NODE_ENV === "production") {
    return fail(403, "Tokens are disabled in production until rate limiting is added.");
  }

  const apiKey = process.env.CARTESIA_API_KEY?.trim();
  if (!apiKey) {
    return fail(503, "No Cartesia key yet. Add CARTESIA_API_KEY to apps/web/.env.local.");
  }

  try {
    const response = await fetch("https://api.cartesia.ai/access-token", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Cartesia-Version": CARTESIA_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ grants: { tts: true, stt: true }, expires_in: 60 }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return fail(502, `Cartesia refused the token request (status ${response.status}). Check the key.`);
    }
    const parsed = TokenResponse.safeParse(await response.json());
    if (!parsed.success) return fail(502, "Cartesia sent back an unexpected token response.");
    return Response.json(parsed.data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(502, "Couldn't reach Cartesia.");
  }
}

function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}
