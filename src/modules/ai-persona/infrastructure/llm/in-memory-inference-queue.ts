import type { IInferenceQueuePort } from "../../application/ports/inference-queue.port.ts";

export class InMemoryInferenceQueue implements IInferenceQueuePort {
  pending = 0;
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const start = Date.now();
    this.pending++;
    const next = this.tail.then(async () => {
      const runAt = Date.now();
      try {
        return await task();
      } finally {
        this.pending--;
        console.info("[Inference]", { waitMs: runAt - start, runMs: Date.now() - runAt, pending: this.pending });
      }
    });
    this.tail = next.catch(() => undefined);
    return next;
  }
}
