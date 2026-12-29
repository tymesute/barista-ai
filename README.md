# Barista AI

A voice agent you can talk to in your browser that tries not to interrupt you, compared side by side with a typical bot.

**Status:** early. You can order from a cafe out loud with Agent A, the basic bot, and talk over it. Agent B, the turn-taking protocol, moods and benchmark are planned.

## Run it

Needs Node 22+, pnpm, a [Cartesia](https://play.cartesia.ai) key for the voice and a [Gemini](https://aistudio.google.com/apikey) key for the replies.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then add both API keys
pnpm dev                                       # http://localhost:3100
```

While a session is running, mic audio is sent to Cartesia and the text of the conversation to Gemini.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | Next.js site: test page, mic capture, playback, conversation memory, server routes |
| `packages/schema` | Zod types shared by everything |
| `packages/scenarios` | Conversation templates as data, and the agent's instructions |
| `packages/protocol` | Turn-taking decisions as pure TypeScript, with tests |

`pnpm test`, `pnpm typecheck` and `pnpm build` run in CI.
