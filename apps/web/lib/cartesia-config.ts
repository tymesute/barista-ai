// Every Cartesia setting in one place.
/** Which version of their API we use, so an update can't surprise us. */
export const CARTESIA_VERSION = "2026-08-14";
/** Speech to text: turns the caller's voice into words. */
export const STT_MODEL = "ink-2";
/** Text to speech: turns our reply into a voice. */
export const TTS_MODEL = "sonic-3.6";
/** A stock voice from Cartesia's quickstart. Browse others at play.cartesia.ai/voices */
export const VOICE_ID = "f786b574-daa5-4673-aa0c-cbe3e8534c02";
/** Sound measurements per second: enough for speech from the mic, more for playback. */
export const MIC_SAMPLE_RATE = 16_000;
export const VOICE_SAMPLE_RATE = 44_100;
