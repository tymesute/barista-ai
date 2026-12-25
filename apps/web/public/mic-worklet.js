// Cuts the microphone's sound into 20 ms pieces and hands them to listener.ts.
// It runs on the browser's audio thread, so a busy page can't cause gaps.
// Plain JavaScript because the browser loads this file directly, uncompiled.
class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // One piece ("frame") is a list of numbers: 320 of them at 16,000 per second.
    this.size = Math.round(sampleRate * 0.02);
    this.frame = new Int16Array(this.size);
    this.filled = 0;
  }

  // The browser calls this over and over with a little more sound each time.
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    for (const sample of samples) {
      // Convert from -1..1 to the whole numbers Cartesia expects.
      const clamped = Math.max(-1, Math.min(1, sample));
      this.frame[this.filled++] = clamped * 32767;
      if (this.filled === this.size) {
        // Full: send it to the page, then start an empty one.
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Int16Array(this.size);
        this.filled = 0;
      }
    }
    return true; // keep running
  }
}

registerProcessor("mic-processor", MicProcessor);
