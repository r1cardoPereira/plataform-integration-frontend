export interface EventRecord {
  id: number | string;
  external_id: string;
  event_type: string;
  status: string;
  project_id: number | string;
  created_at: string;
  updated_at: string;
  retry_count?: number;
  dead_lettered_at?: string | null;
}

export interface EventDetail extends EventRecord {
  payload?: unknown;
  jobs?: {
    id: number | string;
    status: string;
    error_message: string | null;
    created_at: string;
  }[];
}

export function eventStatusColor(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === 'SUCCESS') return 'var(--state-success)';
  if (normalized === 'FAILED' || normalized === 'DEAD_LETTER') return 'var(--state-danger)';
  return 'var(--state-warn)';
}
