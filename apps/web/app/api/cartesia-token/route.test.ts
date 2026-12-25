import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const cartesia = vi.fn();

beforeEach(() => {
  cartesia.mockImplementation(async () => Response.json({ token: "pass", extra: 1 }));
  vi.stubGlobal("fetch", cartesia);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("CARTESIA_API_KEY", "fake-key");
});

describe("POST /api/cartesia-token", () => {
  it("returns only the short-lived token, never cached, never the key", async () => {
    const response = await POST();
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ token: "pass" });
    expect(body).not.toContain("fake-key");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("is switched off in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await POST()).status).toBe(403);
    expect(cartesia).not.toHaveBeenCalled();
  });

  it("explains a missing or blank key without calling Cartesia", async () => {
    vi.stubEnv("CARTESIA_API_KEY", "  ");
    expect((await POST()).status).toBe(503);
    expect(cartesia).not.toHaveBeenCalled();
  });

  it.each([
    ["refuses the key", async () => new Response("fake-key is bad", { status: 401 })],
    ["sends something unexpected", async () => Response.json({ token: "" })],
    ["sends a web page", async () => new Response("<html>")],
    ["can't be reached", async () => Promise.reject(new Error("fake-key offline"))],
  ])("returns a safe error when Cartesia %s", async (_name, behavior) => {
    cartesia.mockImplementation(behavior);
    const response = await POST();
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("fake-key");
  });
});
