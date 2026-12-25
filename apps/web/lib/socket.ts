// Shared by the ears and the mouth: gets a pass and opens a connection to Cartesia.
import { ErrorResponse, TokenResponse } from "@repo/schema";
import { CARTESIA_VERSION } from "./cartesia-config";

/** Asks our own server for a short-lived pass. The real API key never comes here. */
export async function fetchToken(): Promise<string> {
  const response = await fetch("/api/cartesia-token", { method: "POST" });
  const body: unknown = await response.json().catch(() => null); // a crash sends HTML
  const token = TokenResponse.safeParse(body);
  if (response.ok && token.success) return token.data.token;
  const problem = ErrorResponse.safeParse(body);
  throw new Error(problem.success ? problem.data.error : "Couldn't get a Cartesia token.");
}

/**
 * Opens a live two-way connection (a WebSocket), or gives up after 10 seconds.
 * Browsers can't set WebSocket headers, so the short-lived token goes in the URL.
 */
export function openSocket(
  path: string,
  token: string,
  params: Record<string, string> = {},
): Promise<WebSocket> {
  const url = new URL(path, "wss://api.cartesia.ai");
  url.searchParams.set("cartesia_version", CARTESIA_VERSION);
  url.searchParams.set("access_token", token);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const fail = () => {
      socket.close();
      reject(new Error(`Couldn't connect to Cartesia (${path}).`));
    };
    const timer = setTimeout(fail, 10_000);
    socket.onopen = () => {
      clearTimeout(timer);
      socket.onerror = null;
      socket.onclose = null;
      resolve(socket);
    };
    socket.onerror = socket.onclose = () => {
      clearTimeout(timer);
      fail();
    };
  });
}

/** Turns text into data. Returns null instead of crashing if it isn't valid. */
export function parseJson(data: unknown): unknown {
  if (typeof data !== "string") return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}
