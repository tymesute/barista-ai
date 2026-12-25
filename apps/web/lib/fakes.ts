/** Stand-ins for browser features, used only by tests. */
export class FakeSocket {
  readyState: number = WebSocket.OPEN;
  sent: unknown[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;

  send(data: unknown) {
    this.sent.push(typeof data === "string" ? JSON.parse(data) : data);
  }
  close() {
    this.readyState = WebSocket.CLOSED;
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  /** The other side hangs up. */
  drop() {
    this.close();
    this.onclose?.({ code: 1006 });
  }
  asSocket() {
    return this as unknown as WebSocket;
  }
}
