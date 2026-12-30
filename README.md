# Barista AI ☕️

A voice agent you can talk to in your browser. Order from a cafe out loud, and it answers in real time.

- **Streams everything:** it starts speaking before its reply is fully written.
- **Handles interruptions:** talk over it and it stops the voice, cancels the reply and listens.
- **Remembers what you heard:** if you cut it off, only the words that were spoken stay in the conversation.
- **Keeps keys on the server:** the browser gets short-lived tokens, never an API key.

Known limit: it stops at any sound you make, even "mm-hmm".

## How it works

```
mic → Cartesia Ink 2 → decide → Gemini → Cartesia Sonic → speakers
      speech to text   reply,   writes   text to speech
                       stop or  the reply
                       wait
```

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
| `apps/web` | Next.js site: page, mic capture, playback, conversation memory, server routes |
| `packages/schema` | Zod types shared by everything |
| `packages/scenarios` | Conversation templates as data, and the agent's instructions |
| `packages/protocol` | Decides when to reply, stop or wait, as pure TypeScript |

`pnpm test`, `pnpm typecheck` and `pnpm build` run in CI.

Notes on Cartesia's API, with timings we measured, are in [docs/cartesia.md](docs/cartesia.md).
