import { VoiceCheck } from "./voice-check";

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <h1 className="text-2xl font-semibold">Voice check</h1>
      <p className="mt-2 text-neutral-600">
        Can it hear you, talk back, and go quiet when you interrupt? It answers with one fixed
        sentence for now.
      </p>
      <VoiceCheck />
      <footer className="mt-12 text-sm text-neutral-500">
        Your mic audio is sent to Cartesia while a session is running.
      </footer>
    </main>
  );
}
