import { subscribeAvailabilityChange } from '@/lib/realtime-bus';
import { listApprovedLots } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const sendSnapshot = (reason: string) => {
        if (closed) return;
        try {
          const lots = listApprovedLots().map((formatted) => ({
            id: formatted.id,
            available_count: formatted.available_count,
            total_slots: formatted.total_slots,
            availability_by_type: formatted.availability_by_type,
            last_updated_at: formatted.last_updated_at,
            freshness_level: formatted.freshness_level,
            marker_color: formatted.marker_color,
          }));

          const payload = JSON.stringify({ lots, reason, timestamp: new Date().toISOString() });
          controller.enqueue(encoder.encode(`event: availability\ndata: ${payload}\n\n`));
        } catch {
          // Ignore stream errors
        }
      };

      // Initial snapshot once on connect
      sendSnapshot('connect');

      // Event-driven updates (zero disk polling)
      const unsubscribe = subscribeAvailabilityChange((info) => {
        sendSnapshot(info.reason);
      });

      // Lightweight keepalive comment every 25s
      const keepalive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          // ignore
        }
      }, 25_000);

      req.signal.addEventListener('abort', () => {
        closed = true;
        unsubscribe();
        clearInterval(keepalive);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
