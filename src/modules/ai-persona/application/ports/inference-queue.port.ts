export interface IInferenceQueuePort {
  run<T>(task: () => Promise<T>): Promise<T>;
}
