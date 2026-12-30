import { Scenario } from "@repo/schema";

/** The cafe template: change the menu, stock or rules here. Prices are in cents. */
export const cafe = Scenario.parse({
  id: "cafe",
  name: "Cafe order",
  role: "You take orders at the counter of a cafe.",
  openingLine: "Hi, welcome in! What can I get you?",
  taskCard:
    "Order two drinks and something to eat. Partway through, change your mind about one of them.",
  menu: [
    { id: "latte", name: "Latte", madeWith: "whole milk", price: { small: 400, medium: 450, large: 500 }, inStock: true },
    { id: "cappuccino", name: "Cappuccino", madeWith: "whole milk", price: { small: 400, medium: 450, large: 500 }, inStock: true },
    { id: "americano", name: "Americano", price: { small: 300, medium: 350, large: 400 }, inStock: true },
    { id: "cold-brew", name: "Cold brew", price: { small: 400, medium: 450, large: 500 }, inStock: true },
    { id: "hot-chocolate", name: "Hot chocolate", madeWith: "whole milk", price: { small: 350, medium: 400, large: 450 }, inStock: true },
    { id: "croissant", name: "Butter croissant", price: 350, inStock: true },
    // Sold out on purpose: it creates a natural moment of hesitation or frustration.
    { id: "muffin", name: "Blueberry muffin", price: 350, inStock: false },
  ],
  menuNote: "Lattes, cappuccinos and hot chocolates come with whole milk. Oat or almond on request, at no extra charge.",
  rules: [
    "Keep replies to one or two short spoken sentences, and ask one question at a time.",
    "If something isn't on the menu, say so and suggest the closest item.",
    "If something is sold out, say it's out today and offer another item.",
    "If something is unclear, or a size is missing, ask a short question.",
    "Never invent items, prices or discounts. Stay on the cafe order.",
    "When the customer is done ordering, always repeat every item with its size and milk, then the total, and ask if that's right. Never give the total without the items.",
    "Once they say it's right, thank them and say goodbye.",
    'An order is complete once you know each item and its size. Then say it back and ask if they\'d like anything else, for example: "One large latte. Anything else?"',
    "Drinks are made as the menu says, so don't ask how they want them made. If the customer brings up milk themselves, you can swap in oat or almond for free.",
  ],
});
