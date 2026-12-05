type Listener = () => void;

const listeners = new Set<Listener>();

export function notifyAuthChanged() {
  for (const listener of listeners) listener();
}

export function subscribeAuthChanged(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
