/**
 * Work started after an answer has gone: the webhook answers HelloAsso at once, then processes.
 * Tests and the shutdown wait for what is still running.
 */
export interface Background {
  run(work: () => Promise<unknown>): void;
  idle(): Promise<void>;
}

export function createBackground(onError: (error: unknown) => void): Background {
  const running = new Set<Promise<unknown>>();
  return {
    run(work) {
      const task = work().catch(onError);
      running.add(task);
      void task.finally(() => running.delete(task));
    },
    async idle() {
      while (running.size > 0) await Promise.allSettled([...running]);
    },
  };
}
