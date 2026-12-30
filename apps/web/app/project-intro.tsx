const FEATURES = [
  { title: "Answers quickly", detail: "It starts speaking before its reply is fully written." },
  { title: "Lets you interrupt", detail: "Talk over it and it stops, then answers what you said." },
  {
    title: "Remembers what you heard",
    detail: "If you cut it off, it keeps only the words that were spoken.",
  },
];

/** The top of the page: what this is, before the visitor tries it. */
export function ProjectIntro() {
  return (
    <header>
      <p className="text-sm text-neutral-600">Barista AI</p>
      <h1 className="mt-2 max-w-2xl text-3xl font-semibold text-balance">
        A voice agent that takes your cafe order
      </h1>
      <p className="mt-4 max-w-2xl text-neutral-700">
        Talk to it in your browser. It listens with Cartesia&apos;s speech recognition, writes its
        replies with Gemini, and speaks them with a Cartesia voice.
      </p>
      <dl className="mt-8 grid gap-6 text-sm sm:grid-cols-3">
        {FEATURES.map(({ title, detail }) => (
          <div key={title} className="border-t border-neutral-200 pt-3">
            <dt className="font-medium">{title}</dt>
            <dd className="mt-1 text-neutral-700">{detail}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}
