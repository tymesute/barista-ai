# Barista AI

A voice agent you can talk to in your browser that tries not to interrupt you, compared side by side with a typical bot.

**Status:** early. There is one test page that listens, replies with a fixed sentence, and stops when you talk over it. The turn-taking protocol, moods and benchmark are planned.

## Run it

Needs Node 22+, pnpm and a [Cartesia](https://play.cartesia.ai) account.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then add your Cartesia API key
pnpm dev                                       # http://localhost:3100
```

Mic audio is sent to Cartesia while a session is running.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | Next.js site: test page, mic capture, playback, token route |
| `packages/schema` | Zod types shared by everything |
| `packages/protocol` | Turn-taking decisions as pure TypeScript, with tests |

`pnpm test`, `pnpm typecheck` and `pnpm build` run in CI.
