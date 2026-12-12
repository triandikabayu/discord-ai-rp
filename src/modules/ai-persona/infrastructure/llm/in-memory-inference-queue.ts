import type { IInferenceQueuePort } from "../../application/ports/inference-queue.port.ts";

export class InMemoryInferenceQueue implements IInferenceQueuePort {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.tail.then(task, task);
    this.tail = next.catch(() => undefined);
    return next;
  }
}
