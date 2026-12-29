# Cartesia notes

From Cartesia's and LiveKit's docs, read Dec 20, 2026. Re-check before building.

## Models

- Voice (TTS): **Sonic 3.6** (`sonic-3.6`), their fastest. Pin the dated snapshot (`sonic-3.6-2026-08-27`) for reproducible benchmarks.
- Speech-to-text: **Ink 2** (`ink-2`), built for voice agents, with built-in turn detection (candidate fourth listening engine). `ink-whisper` is the older model; reportedly the one to use when you need word timestamps.

## TTS WebSocket

- Stream LLM tokens in with one `context_id` per reply: `continue: true` on each chunk, `false` on the last. Text is joined verbatim, so handle spaces yourself.
- `cancel` only stops generations that haven't started. On a real interruption, stop playback in the browser immediately and drop the remaining audio for that context.
- Word timestamps over WebSocket: **not confirmed**.

## Controls

- `generation_config.speed` 0.6–1.5, `volume` 0.5–2.0, `emotion` (~60 values, English only). Use for Agent B: confused → slower and calmer; frustrated → calm.
- Inline tags exist (`<speed>`, `<volume>`, `<emotion>`, `[laughter]`).

## Audio formats

- WebSocket output is raw PCM: `pcm_f32le`, `pcm_s16le`, `pcm_mulaw`, `pcm_alaw` at 8k–48k.
- Browser playback: `pcm_f32le` at the `AudioContext` sample rate.
- Phone-quality mode: `pcm_mulaw` at 8000.

## Auth

- Never ship the API key to the browser. Server mints short-lived tokens via `POST https://api.cartesia.ai/access-token` with grants (`tts`, `stt`) and `expires_in`; browser passes `access_token` on the WebSocket.

## SDKs

- `@cartesia/cartesia-js` (Node and browser).
- LiveKit Node plugin `@livekit/agents-plugin-cartesia` is TTS only; plan is to skip LiveKit and connect the browser to Cartesia directly (deploys fully on Vercel).

## Pricing (cartesia.ai/pricing)

- Free: 20K credits/month. Pro: $5/month, 100K. Startup: $49/month, 1.25M.
- TTS ~1 credit per character (~750 per minute of speech); STT ~3 credits per second.
- Rough call cost ~550 credits per minute → Free ≈ 35 call-minutes, Pro ≈ 180.

## Day-1 checks

- Ink 2 streaming from the browser with an access token.
- Sonic streaming with a local stop on interruption.
- Whether Ink 2's turn signal is exposed in a usable form.

## Confirmed from the docs, Dec 23, 2026 (not yet tested with a key)

- Ink 2's turn signal is available at `wss://api.cartesia.ai/stt/turns/websocket`. Events: `turn.start`, `turn.update`, `turn.eager_end`, `turn.resume`, `turn.end`.
- It sends events only, not the underlying 0–1 likelihood. Thresholds can be tuned when connecting or mid-stream.
- The docs say it detects turns semantically, including hesitation mid-sentence, so expect it to be a strong Agent A.
- Transcripts are cumulative within a turn and never revised.
- Word timestamps need `ink-preview`; `ink-2` sends text only.
- Access tokens last up to 1 hour. The token guide's list of STT endpoints doesn't mention `/stt/turns/websocket`, but the API reference says the `stt` grant covers any STT endpoint. Test this first.

## First real results, Dec 24, 2026

Two short sessions (one person, one synthetic voice), so treat these as rough.

- Browser streaming works with a short-lived token for both Ink 2 and Sonic, including `/stt/turns/websocket`.
- Ink 2 held the turn through "um" all three times.
- A sound during playback stopped the agent about 260–370 ms after the sound began (synthetic voice, volume-based estimate).
- Going quiet to `turn.end`: about 450–750 ms. Reply request to first audio: about 140–350 ms. No LLM yet.
- "Mm-hmm" and "stop" both stop the agent, and then each gets a reply as if it were a full turn.
- Not yet tested at this point: long pauses, background noise, phone-quality audio, and echo on speakers.

## Longer session, Dec 25, 2026

One person, 130 seconds, six turns, following a script meant for laptop speakers without headphones.

- Four replies of 9–10 seconds each played to the end with no self-interruption.
- The connection outlived the 60-second token, including about 68 seconds with nobody talking, then heard and answered the next turn normally.
- The scripted "um" plus pause stayed one turn. The log doesn't measure how long the pause was.
- "Mm-hmm" and "stop" each stopped the agent, with `turn.start` about 380 ms and 205 ms after the sound began. Each then got its own full reply.
- Going quiet to `turn.end`: about 220–940 ms. Reply request to first audio: about 130–300 ms. Both are rough.
- The first words of the session were missed. The caller was probably already talking when the connection opened.
- Still not tested: background noise, phone-quality audio, other people and other speakers.

## Text in pieces, tested Dec 29, 2026

A few runs with one voice, so treat the times as rough.

- Pieces sent 60 ms apart started speaking about 190 ms after the first, against 130–290 ms for the whole sentence at once. The default buffering waits for a natural break.
- A pause of up to 4 seconds between pieces was fine: speech continued when the next piece arrived.
- `done` came only after the closing message (`continue: false` with an empty transcript).
- Closing a reply that had no text returns the error "No valid transcripts passed."
- Cancelling an unknown `context_id` returns an error that carries that same id.
- With `add_timestamps: true`, Sonic sends each word's start and end in seconds of reply audio, usually just after that audio. Words match the text sent, punctuation included, even when a piece ends mid-word.

## Sources

- https://docs.cartesia.ai/llms.txt
- https://docs.cartesia.ai/use-the-api/tts-websocket/contexts.md
- https://docs.cartesia.ai/build-with-cartesia/capability-guides/volume-speed-emotion.md
- https://docs.cartesia.ai/build-with-cartesia/capability-guides/tts-output-audio-format.md
- https://docs.cartesia.ai/get-started/authenticate-your-client-applications.md
- https://docs.livekit.io/agents/models/tts/cartesia/
- https://cartesia.ai/pricing
