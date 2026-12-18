import { EventEmitter } from 'node:events';

const globalBus = globalThis as unknown as {
  __parkingoRealtimeBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalBus.__parkingoRealtimeBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalBus.__parkingoRealtimeBus = emitter;
  }
  return globalBus.__parkingoRealtimeBus;
}

export function emitAvailabilityChange(reason: string): void {
  getBus().emit('availability', { reason, at: Date.now() });
}

export function subscribeAvailabilityChange(listener: (info: { reason: string; at: number }) => void): () => void {
  const bus = getBus();
  bus.on('availability', listener);
  return () => {
    bus.off('availability', listener);
  };
}
