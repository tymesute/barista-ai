import { cafe } from "@repo/scenarios";
import { ProjectIntro } from "./project-intro";
import { ScenarioCard } from "./scenario-card";
import { VoiceCheck } from "./voice-check";

export default function Page() {
  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <ProjectIntro />

      <section className="mt-12 border-t border-neutral-200 pt-10">
        <h2 className="text-2xl font-semibold">Try it: {cafe.name.toLowerCase()}</h2>
        <p className="mt-2 max-w-2xl text-neutral-600">
          Press Start and order out loud, the way you would at a counter. This is Agent A, the
          typical bot, so it stops at any sound you make, even &ldquo;mm-hmm&rdquo;.
        </p>
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <ScenarioCard scenario={cafe} />
          <VoiceCheck scenario={cafe} />
        </div>
      </section>

      <footer className="mt-12 text-sm text-neutral-500">
        While a session is running, your mic audio is sent to Cartesia and the text of the
        conversation to Google&apos;s Gemini.
      </footer>
    </main>
  );
}
