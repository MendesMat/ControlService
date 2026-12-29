/** Replaces `navigator.locks`, which jsdom does not have: one holder per name at a time, in order of arrival. */
export function fakeLocks() {
  const queues = new Map<string, Promise<unknown>>();

  const locks = {
    request<T>(name: string, task: () => Promise<T>): Promise<T> {
      const previous = queues.get(name) ?? Promise.resolve();
      const run = previous.then(task);
      queues.set(
        name,
        run.catch(() => {}),
      );
      return run;
    },
  };

  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: locks,
  });
}
