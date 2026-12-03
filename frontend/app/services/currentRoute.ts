import { createNavigationContainerRef } from '@react-navigation/native';

import type { RootStackParamList } from '../types/navigation';

/**
 * The screen on top right now, for code outside the navigator (the update provider waits to
 * restart while someone is filling in a form). App.tsx attaches the ref and reports changes.
 */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

type Listener = (routeName: string | undefined) => void;

let current: string | undefined;
const listeners = new Set<Listener>();

/** Called from NavigationContainer onReady / onStateChange. */
export function reportRouteChange(): void {
  const next = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
  if (next === current) {
    return;
  }
  current = next;
  for (const listener of listeners) {
    listener(current);
  }
}

export function currentRouteName(): string | undefined {
  return current;
}

export function subscribeRoute(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
