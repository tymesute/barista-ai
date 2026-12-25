import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const log = {
  id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  startedAt: "2026-01-02T03:04:05.000Z",
  agent: "A",
  engine: "ink-2",
  events: [{ atMs: 0, type: "connected" }],
};
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "session-log-"));
  vi.spyOn(process, "cwd").mockReturnValue(folder);
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => rm(folder, { recursive: true }));

const send = (body: string, type = "application/json") =>
  POST(new Request("http://localhost/", { method: "POST", body, headers: { "Content-Type": type } }));
const saved = () => readdir(path.join(folder, "session-logs")).catch(() => []);

describe("POST /api/session-log", () => {
  it("keeps one file per session, holding the newest copy", async () => {
    await send(JSON.stringify(log));
    await send(JSON.stringify({ ...log, events: [...log.events, { atMs: 9, type: "session_end" }] }));
    expect(await saved()).toEqual(["2026-01-02T03-04-05_7c9e6679.json"]);
    const file = await readFile(path.join(folder, "session-logs", (await saved())[0]!), "utf8");
    expect(JSON.parse(file).events).toHaveLength(2);
  });

  it.each([
    ["broken JSON", "{oops", "application/json", 400],
    ["an id that tries to escape the folder", JSON.stringify({ ...log, id: "../../evil" }), "application/json", 400],
    ["plain text from another website", JSON.stringify(log), "text/plain", 415],
  ])("saves nothing for %s", async (_name, body, type, status) => {
    expect((await send(body, type)).status).toBe(status);
    expect(await saved()).toEqual([]);
  });

  it("is switched off in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await send(JSON.stringify(log))).status).toBe(403);
    expect(await saved()).toEqual([]);
  });
});
