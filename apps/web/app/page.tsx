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
          Press Start and order out loud, the way you would at a counter. Agent A can hear you, but
          it can&apos;t take your order yet: it answers with one fixed sentence for now.
        </p>
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <ScenarioCard scenario={cafe} />
          <VoiceCheck />
        </div>
      </section>

      <footer className="mt-12 text-sm text-neutral-500">
        Your mic audio is sent to Cartesia while a session is running.
      </footer>
    </main>
  );
}
