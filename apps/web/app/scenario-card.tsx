import type { MenuItem, Scenario } from "@repo/schema";

/**
 * What the tester sees: their task and the menu. It never shows what's sold out,
 * because finding that out from the agent is part of the test.
 */
export function ScenarioCard({ scenario }: { scenario: Scenario }) {
  return (
    <section className="space-y-6">
      <div className="rounded-md bg-amber-50 px-4 py-3">
        <h3 className="font-medium">Your task</h3>
        <p className="mt-1">{scenario.taskCard}</p>
      </div>

      <div className="rounded-md bg-stone-100 p-4 sm:p-5">
        <h3 className="font-medium">Menu</h3>
        <table className="mt-2 w-full text-sm tabular-nums">
          <thead className="text-stone-600">
            <tr>
              <th scope="col" className="py-2 text-left font-normal">Item</th>
              <th scope="col" className="py-2 text-right font-normal">Small</th>
              <th scope="col" className="py-2 text-right font-normal">Medium</th>
              <th scope="col" className="py-2 text-right font-normal">Large</th>
            </tr>
          </thead>
          <tbody>
            {scenario.menu.map((item) => (
              <tr key={item.id} className="border-t border-stone-300">
                <th scope="row" className="py-2 text-left font-medium">{item.name}</th>
                <Prices price={item.price} />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-stone-600">{scenario.menuNote}</p>
      </div>
    </section>
  );
}

function Prices({ price }: { price: MenuItem["price"] }) {
  if (typeof price === "number") {
    return (
      <td colSpan={3} className="py-2 text-right">
        <span className="text-stone-600">One size</span> {dollars(price)}
      </td>
    );
  }
  return [price.small, price.medium, price.large].map((cents, column) => (
    <td key={column} className="py-2 text-right">{dollars(cents)}</td>
  ));
}

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
