import { useAppUpdates } from '../contexts/AppUpdatesContext';

/**
 * True when this build must be updated before it can be used. AppUpdatesProvider asks the
 * server at start and on every return to the app, and fails open: offline never blocks.
 */
export function useUpdateRequired(): boolean {
  return useAppUpdates().store.kind === 'required';
}
