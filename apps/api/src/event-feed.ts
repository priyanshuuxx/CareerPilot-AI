export type CareerEvent = { id: string; type: string; createdAt: Date; data: unknown };

export function formatSseEvent(event: CareerEvent) {
  return `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
}
