const COMPARISON = [
  {
    skill: "Knowing when to talk",
    rows: [
      {
        moment: "You pause mid-thought: “Can I get, um…”",
        a: "May think you've finished and jump in",
        b: "Waits for the rest",
      },
      {
        moment: "You say “mm-hmm” while it's talking",
        a: "Stops, as if you'd interrupted",
        b: "Keeps going",
      },
    ],
  },
  {
    skill: "Noticing how you feel, and acting on it",
    rows: [
      {
        moment: "You sound confused",
        a: "Carries on as normal",
        b: "Slows down and says it another way",
      },
      {
        moment: "You're getting frustrated",
        a: "Carries on as normal",
        b: "Acknowledges it, then offers a person",
      },
      {
        moment: "You sound happy",
        a: "Carries on as normal",
        b: "Picks that moment to suggest an extra",
      },
    ],
  },
];

/** The top of the page: what the project is, before the visitor tries it. */
export function ProjectIntro() {
  return (
    <header>
      <p className="text-sm text-neutral-600">Barista AI</p>
      <h1 className="mt-2 max-w-2xl text-3xl font-semibold text-balance">
        Can a voice agent tell when you&apos;re done talking, and how you feel?
      </h1>
      <p className="mt-4 max-w-2xl text-neutral-700">
        Many voice agents cut you off when you pause, and carry on the same way when you&apos;re
        confused or annoyed. This project compares two agents with the same voice, the same AI model
        and the same script. Agent B adds two skills: knowing when to talk, and noticing your mood
        so it can change how it responds.
      </p>

      <div className="mt-8">
        <table className="w-full table-fixed text-left text-sm">
          <thead>
            <tr className="align-top">
              <th scope="col" className="w-1/3 py-3 pr-3 sm:pr-4 font-normal text-neutral-600">What happens</th>
              <th scope="col" className="w-1/3 py-3 pr-3 sm:pr-4 font-medium">
                Agent A: the basic one
                <span className="block font-normal text-neutral-600">You can try its listening below</span>
              </th>
              <th scope="col" className="w-1/3 py-3 font-medium">
                Agent B: the better listener
                <span className="block font-normal text-neutral-600">Planned, not built yet</span>
              </th>
            </tr>
          </thead>
          {COMPARISON.map(({ skill, rows }) => (
            <tbody key={skill}>
              <tr className="border-t border-neutral-200">
                <th scope="rowgroup" colSpan={3} className="bg-neutral-50 px-3 py-2 font-medium">
                  {skill}
                </th>
              </tr>
              {rows.map((row) => (
                <tr key={row.moment} className="border-t border-neutral-200 align-top">
                  <th scope="row" className="py-3 pr-3 font-normal sm:pr-4">{row.moment}</th>
                  <td className="py-3 pr-3 text-neutral-700 sm:pr-4">{row.a}</td>
                  <td className="py-3 text-neutral-700">{row.b}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </header>
  );
}
