import { useCallback, useEffect, useState } from 'react';
import type { BirthdayConfig } from '../types/birthday';
import { ConfigError, loadConfig } from '../utils/loadConfig';

export type ConfigState =
  | { status: 'loading' }
  | { status: 'ready'; config: BirthdayConfig }
  | { status: 'error'; details: string[] };

export function useBirthdayConfig(): ConfigState & { retry: () => void } {
  const [state, setState] = useState<ConfigState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    loadConfig(controller.signal).then(
      (config) => {
        if (!controller.signal.aborted) setState({ status: 'ready', config });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        const details =
          error instanceof ConfigError ? error.details : ['Something went wrong while loading.'];
        setState({ status: 'error', details });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}
