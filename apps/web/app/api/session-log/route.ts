import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SessionLog } from "@repo/schema";

const FOLDER = "session-logs";

/** Saves a test session to a git-ignored file. Local development only. */
export async function POST(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "Session logs are only saved locally." }, { status: 403 });
  }
  // Other websites can't send JSON here without the browser asking first.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Expected JSON." }, { status: 415 });
  }
  const parsed = SessionLog.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid session log." }, { status: 400 });
  }

  const { id, startedAt } = parsed.data;
  const time = new Date(startedAt).toISOString().slice(0, 19).replaceAll(":", "-");
  const file = `${time}_${id.slice(0, 8)}.json`;
  const folder = path.join(process.cwd(), FOLDER);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, file), JSON.stringify(parsed.data, null, 2));
  return Response.json({ file });
}
