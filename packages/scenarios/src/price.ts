/** 450 becomes "$4.50". */
export function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
