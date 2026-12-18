import { useRef, useState } from 'react';
import { api } from '@/api/api';

export type EventRetryState =
  | { type: 'pending' }
  | { type: 'success' | 'error'; message: string };

export function useEventRetry(onRetried: () => void) {
  const inFlight = useRef(new Set<string>());
  const [retries, setRetries] = useState(() => new Map<string, EventRetryState>());

  const retryEvent = async (id: number | string) => {
    const key = String(id);
    if (inFlight.current.has(key)) return;

    const setRetry = (state: EventRetryState) => {
      setRetries((current) => new Map(current).set(key, state));
    };
    inFlight.current.add(key);
    setRetry({ type: 'pending' });

    try {
      const res = await api.post(`/api/v1/events/${id}/retry`);
      setRetry({ type: 'success', message: res.data?.message || 'Evento enfileirado para reprocessamento.' });
      onRetried();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setRetry({ type: 'error', message: apiErr.response?.data?.error || apiErr.message || 'Falha ao reprocessar evento.' });
    } finally {
      inFlight.current.delete(key);
    }
  };

  return { retries, retryEvent };
}
