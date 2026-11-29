export function createClientTransactionId() {
  return `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}
