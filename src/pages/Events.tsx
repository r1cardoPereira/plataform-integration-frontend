// src/pages/Events.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { api } from '@/api/api';
import { useAuthStore } from '@/store/authStore';
import { EventDetailModal } from '@/components/events/EventDetailModal';
import { EventTable } from '@/components/events/EventTable';
import { useEventRetry } from '@/components/events/useEventRetry';
import { EventSimulatorModal, type SimulatorProject } from '@/components/events/EventSimulatorModal';
import type { EventRecord } from '@/types/events';

export function Events() {
  const { activeProjectId, user } = useAuthStore();
  const isWritable = user?.role === 'master_admin' || user?.role === 'admin_customer';
  return <ProjectEvents key={activeProjectId} activeProjectId={activeProjectId} isWritable={isWritable} />;
}

function ProjectEvents({ activeProjectId, isWritable }: { activeProjectId: string | null; isWritable: boolean }) {
  const [activeProject, setActiveProject] = useState<SimulatorProject | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [refreshInterval, setRefreshInterval] = useState(0);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [listRefresh, setListRefresh] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState<number | string | null>(null);
  const listRequest = useRef(0);
  const { retries, retryEvent } = useEventRetry(() => setListRefresh((version) => version + 1));

  const fetchEvents = useCallback(async (silent = false) => {
    const request = ++listRequest.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (activeProjectId) params.project_id = String(activeProjectId);
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.event_type = typeFilter;

      const res = await api.get('/api/v1/events', { params });
      if (request !== listRequest.current) return;
      const records: EventRecord[] = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setEvents(records.filter((event) => String(event.project_id) === String(activeProjectId)));
    } catch (err: unknown) {
      if (request !== listRequest.current) return;
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Falha ao carregar eventos.');
    } finally {
      if (request === listRequest.current) {
        setLoading(false);
        setManualRefreshing(false);
      }
    }
  }, [activeProjectId, statusFilter, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void fetchEvents(), 0);
    return () => {
      clearTimeout(timer);
      listRequest.current += 1;
    };
  }, [fetchEvents, listRefresh]);

  useEffect(() => {
    if (refreshInterval === 0) return;
    const timer = setInterval(() => void fetchEvents(true), refreshInterval * 1000);
    return () => clearInterval(timer);
  }, [fetchEvents, refreshInterval]);

  useEffect(() => {
    if (!isWritable || !activeProjectId) return;
    let active = true;
    api.get('/api/v1/projects').then((res) => {
      if (!active) return;
      const list: SimulatorProject[] = Array.isArray(res.data) ? res.data : [];
      setActiveProject(list.find((project) => String(project.id) === String(activeProjectId) && project.api_key) || null);
    }).catch(() => {
      if (active) setActiveProject(null);
    });
    return () => { active = false; };
  }, [isWritable, activeProjectId]);

  const simulatorTarget = isWritable ? activeProject : null;

  const handleManualRefresh = () => {
    setManualRefreshing(true);
    void fetchEvents();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[var(--ink-primary)]">
            Mesa de Eventos
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Registro imutável de ingestões recebidas via <code className="font-mono">X-API-KEY</code> com inspeção de payload e reprocessamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Intervalo de atualização"
            value={refreshInterval}
            onChange={(e) => setRefreshInterval(Number(e.target.value))}
            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] outline-none"
          >
            <option value={0}>Manual</option>
            <option value={10}>Auto 10s</option>
            <option value={30}>Auto 30s</option>
            <option value={60}>Auto 60s</option>
          </select>

          {simulatorTarget && (
            <button
              type="button"
              onClick={() => setSimulatorOpen(true)}
              className="px-3.5 py-2 border border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ink-primary)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Send size={13} />
              <span>Simular Evento</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading || manualRefreshing}
            className="px-4 py-2 bg-[var(--bg-inverted)] text-[var(--ink-inverted)] disabled:opacity-50 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={13} className={manualRefreshing ? 'animate-spin' : ''} />
            <span>Recarregar</span>
          </button>
        </div>
      </div>

      <EventTable
        events={events}
        loading={loading}
        error={error}
        statusFilter={statusFilter}
        typeFilter={typeFilter}
        onStatusFilterChange={setStatusFilter}
        onTypeFilterChange={setTypeFilter}
        onInspect={setSelectedEventId}
        onSimulate={simulatorTarget ? () => setSimulatorOpen(true) : undefined}
      />
      {selectedEventId !== null && (
        <EventDetailModal
          key={selectedEventId}
          eventId={selectedEventId}
          isWritable={isWritable}
          refreshInterval={refreshInterval}
          retry={retries.get(String(selectedEventId))}
          onRetry={() => void retryEvent(selectedEventId)}
          onClose={() => setSelectedEventId(null)}
        />
      )}
      <EventSimulatorModal
        project={simulatorOpen ? simulatorTarget : null}
        onClose={() => setSimulatorOpen(false)}
        onEventSent={() => fetchEvents(true)}
      />
    </div>
  );
}
