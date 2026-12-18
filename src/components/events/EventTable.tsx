import { AlertCircle, Eye, Send } from 'lucide-react';
import { eventStatusColor, type EventRecord } from '@/types/events';

interface EventTableProps {
  events: EventRecord[];
  loading: boolean;
  error: string | null;
  statusFilter: string;
  typeFilter: string;
  onStatusFilterChange: (status: string) => void;
  onTypeFilterChange: (type: string) => void;
  onInspect: (id: number | string) => void;
  onSimulate?: () => void;
}

export function EventTable({
  events, loading, error, statusFilter, typeFilter,
  onStatusFilterChange, onTypeFilterChange, onInspect, onSimulate,
}: EventTableProps) {
  const hasFilters = Boolean(statusFilter || typeFilter);
  return (
    <>
      {/* Filters */}
      <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[160px]">
          <label
            htmlFor="events-status-filter"
            className="block font-mono text-[10px] uppercase tracking-widest text-[var(--ink-muted)] mb-1"
          >
            STATUS
          </label>
          <select
            id="events-status-filter"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-1.5 font-mono text-xs text-[var(--ink-primary)] outline-none"
          >
            <option value="">Todos</option>
            <option value="SUCCESS">SUCCESS (Sucesso)</option>
            <option value="PENDING">PENDING (Na fila)</option>
            <option value="PROCESSING">PROCESSING (Processando)</option>
            <option value="FAILED">FAILED (Falhou)</option>
            <option value="DEAD_LETTER">DEAD_LETTER (Fila de falhas)</option>
          </select>
        </div>

        <div className="min-w-[220px] flex-1 max-w-sm">
          <label
            htmlFor="events-type-filter"
            className="block font-mono text-[10px] uppercase tracking-widest text-[var(--ink-muted)] mb-1"
          >
            TIPO DE EVENTO
          </label>
          <input
            id="events-type-filter"
            type="text"
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            placeholder="ex: order.paid"
            className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-1.5 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="border border-[var(--state-danger)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--state-danger)] flex items-center gap-2">
          <AlertCircle size={14} />
          <span>{error}</span>
        </div>
      )}

      {!error && events.length === 0 && !loading && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <div className="font-mono text-xs uppercase tracking-widest text-[var(--ink-muted)]">
            {hasFilters ? 'Nenhum evento corresponde aos filtros.' : 'Nenhum evento registrado'}
          </div>
          {!hasFilters && (
            <p className="text-sm text-[var(--ink-secondary)]">
              Envie um payload para <code className="font-mono">POST /api/v1/events</code> usando a API Key do projeto ativo.
            </p>
          )}
          {!hasFilters && onSimulate && (
            <button
              type="button"
              onClick={onSimulate}
              className="mt-2 px-4 py-2 bg-[var(--bg-inverted)] text-[var(--ink-inverted)] font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              <Send size={13} />
              <span>Simular Evento</span>
            </button>
          )}
        </div>
      )}

      {events.length > 0 && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-[10px] uppercase tracking-widest text-[var(--ink-muted)]">
                <th className="py-3 px-4">External ID</th>
                <th className="py-3 px-4">Event Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Recebido em</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-xs">
              {events.map((evt) => (
                <tr key={evt.id} className="hover:bg-[var(--bg-elevated)]/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-[var(--ink-primary)]">{evt.external_id}</td>
                  <td className="py-3 px-4 font-mono text-[var(--ink-secondary)]">{evt.event_type}</td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase">
                      <span
                        className="w-2 h-2 inline-block"
                        style={{ backgroundColor: eventStatusColor(evt.status) }}
                        aria-hidden="true"
                      />
                      <span>{evt.status}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[var(--ink-muted)] tabular-nums">
                    {new Date(evt.created_at).toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onInspect(evt.id)}
                      className="px-3 py-1 border border-[var(--border-strong)] hover:border-[var(--ink-primary)] font-mono text-[11px] uppercase tracking-wider text-[var(--ink-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>Inspecionar</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
