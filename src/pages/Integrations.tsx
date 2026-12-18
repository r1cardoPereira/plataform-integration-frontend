// src/pages/Integrations.tsx
import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Zap,
  ShieldAlert,
  Loader2,
  KeyRound,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '@/api/api';
import { getApiBaseUrl } from '@/config/env';
import { useAuthStore } from '@/store/authStore';
import {
  ConnectorCatalogItem,
  type ConnectorSavePayload,
  FALLBACK_CONNECTOR_CATALOG,
  SavedIntegration,
  getConnectorMeta,
} from '@/types/connectors';
import { ConnectorForm } from '@/components/integrations/ConnectorForm';
import {
  ConnectionTestModal,
  TestModalData,
} from '@/components/integrations/ConnectionTestModal';

function isConnectorCatalog(data: unknown): data is ConnectorCatalogItem[] {
  return (
    Array.isArray(data) &&
    data.length > 0 &&
    typeof data[0] === 'object' &&
    data[0] !== null &&
    'credential_fields' in data[0]
  );
}

export function Integrations() {
  const { activeProjectId, user } = useAuthStore();
  const isWritable = user?.role === 'master_admin' || user?.role === 'admin_customer';

  const [catalog, setCatalog] = useState<ConnectorCatalogItem[]>(FALLBACK_CONNECTOR_CATALOG);
  const [integrations, setIntegrations] = useState<SavedIntegration[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState<boolean>(false);
  const [editingIntegration, setEditingIntegration] = useState<SavedIntegration | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [testModal, setTestModal] = useState<TestModalData>({
    open: false,
    loading: false,
    integrationId: '',
    integrationName: '',
    systemType: '',
  });

  const notify = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const reloadIntegrations = useCallback(async () => {
    try {
      const res = await api.get('/api/v1/integrations');
      setIntegrations(Array.isArray(res.data) ? res.data : []);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Falha ao carregar conexões.');
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      try {
        const [catalogRes, integrationsRes] = await Promise.allSettled([
          api.get('/api/v1/connectors'),
          api.get('/api/v1/integrations'),
        ]);

        if (!active) return;

        if (catalogRes.status === 'fulfilled' && isConnectorCatalog(catalogRes.value.data)) {
          setCatalog(catalogRes.value.data);
        }

        if (integrationsRes.status === 'fulfilled') {
          setIntegrations(
            Array.isArray(integrationsRes.value.data) ? integrationsRes.value.data : [],
          );
          setError(null);
        } else {
          setError('Falha ao carregar conexões de saída.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitial();
    return () => {
      active = false;
    };
  }, []);

  const filteredIntegrations = integrations.filter(
    (item) => String(item.project_id) === String(activeProjectId),
  );

  const handleSave = async (payload: ConnectorSavePayload) => {
    if (!activeProjectId) return;
    setSubmitting(true);
    try {
      if (editingIntegration) {
        await api.patch(`/api/v1/integrations/${editingIntegration.id}`, {
          integration: payload,
        });
        notify('success', `Conexão "${payload.name}" atualizada.`);
      } else {
        await api.post('/api/v1/integrations', {
          integration: {
            ...payload,
            project_id: activeProjectId,
          },
        });
        notify('success', `Conexão "${payload.name}" registrada.`);
      }
      setShowForm(false);
      setEditingIntegration(null);
      await reloadIntegrations();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: { data?: { messages?: string[]; error?: string } };
        message?: string;
      };
      const msg =
        apiErr.response?.data?.messages?.[0] ||
        apiErr.response?.data?.error ||
        apiErr.message ||
        'Erro ao salvar conexão.';
      notify('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestConnection = async (integration: SavedIntegration) => {
    setTestingId(integration.id);
    setTestModal({
      open: true,
      loading: true,
      integrationId: integration.id,
      integrationName: integration.name,
      systemType: integration.system_type,
    });
    try {
      const res = await api.post(`/api/v1/integrations/${integration.id}/test`);
      setTestModal({
        open: true,
        loading: false,
        integrationId: integration.id,
        integrationName: integration.name,
        systemType: integration.system_type,
        success: Boolean(res.data?.success),
        message: res.data?.message || 'Teste concluído.',
        latency_ms: res.data?.latency_ms,
        tested_at: res.data?.tested_at,
        details: res.data?.details,
        rawResponse: res.data,
      });
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setTestModal({
        open: true,
        loading: false,
        integrationId: integration.id,
        integrationName: integration.name,
        systemType: integration.system_type,
        success: false,
        message:
          apiErr.response?.data?.error ||
          apiErr.message ||
          'Erro inesperado durante handshake.',
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/api/v1/integrations/${id}`);
      setDeleteConfirmId(null);
      notify('success', 'Conexão removida.');
      await reloadIntegrations();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      notify('error', apiErr.response?.data?.error || 'Não foi possível excluir a conexão.');
    }
  };

  const handleOAuthConnect = (integrationId: string) => {
    const cleanUrl = getApiBaseUrl();
    window.location.href = `${cleanUrl}/api/v1/integrations/${integrationId}/oauth/authorize`;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-[var(--ink-primary)]">
            Conexões de Saída
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Conectores ativos do projeto carregados dinamicamente do <code className="font-mono">ConnectorRegistry</code>.
          </p>
        </div>
        {isWritable && !showForm && (
          <button
            type="button"
            onClick={() => {
              setEditingIntegration(null);
              setShowForm(true);
            }}
            className="px-4 py-2 bg-[var(--bg-inverted)] text-[var(--ink-inverted)] hover:opacity-90 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer self-start"
          >
            <Plus size={15} />
            <span>Nova Conexão</span>
          </button>
        )}
      </div>

      {/* Read-Only Banner for regular role */}
      {!isWritable && (
        <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 flex items-center gap-3 text-xs">
          <ShieldAlert size={16} style={{ color: 'var(--state-warn)' }} className="flex-shrink-0" />
          <div>
            <span className="font-semibold text-[var(--ink-primary)]">Acesso de Leitura Ativo.</span>{' '}
            <span className="text-[var(--ink-secondary)]">
              Operadores regulares visualizam conexões sem permissão de criação, edição ou remoção.
            </span>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="border px-4 py-3 flex items-center gap-2.5 text-xs font-mono"
          style={{
            borderColor: toast.type === 'success' ? 'var(--state-success)' : 'var(--state-danger)',
            color: toast.type === 'success' ? 'var(--state-success)' : 'var(--state-danger)',
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Dynamic Form */}
      {showForm && isWritable && (
        <ConnectorForm
          key={editingIntegration?.id || 'new'}
          catalog={catalog}
          editingIntegration={editingIntegration}
          submitting={submitting}
          onSubmit={handleSave}
          onCancel={() => {
            setShowForm(false);
            setEditingIntegration(null);
          }}
        />
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {[1, 2, 3].map((row) => (
            <div key={row} className="p-4 bg-[var(--bg-surface)] animate-pulse flex justify-between">
              <div className="space-y-2">
                <div className="h-3 w-40 bg-[var(--bg-elevated)]" />
                <div className="h-2.5 w-64 bg-[var(--bg-elevated)]" />
              </div>
              <div className="h-7 w-28 bg-[var(--bg-elevated)]" />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="border border-[var(--state-danger)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--state-danger)] flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredIntegrations.length === 0 && (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <div className="font-mono text-xs uppercase tracking-widest text-[var(--ink-muted)]">
            NENHUM CONECTOR CONFIGURADO NESTE PROJETO
          </div>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            Cadastre um endpoint HTTP Webhook, uma tabela Supabase PostgREST ou um canal Slack para
            despachar eventos transformados.
          </p>
        </div>
      )}

      {/* Integrations Catalog Table / Rows */}
      {!loading && filteredIntegrations.length > 0 && (
        <div className="border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {filteredIntegrations.map((integration, idx) => {
            const catalogEntry = catalog.find((c) => c.key === integration.system_type);
            const meta = getConnectorMeta(integration.system_type, idx);
            const supportsOAuth = catalogEntry?.auth_types?.includes('oauth2');
            const previewEntries = Object.entries(integration.credentials || {}).filter(
              ([, val]) => val !== undefined && val !== '',
            );

            return (
              <div
                key={integration.id}
                className="flex flex-col md:flex-row md:items-stretch justify-between"
              >
                <div className="flex items-stretch min-w-0 flex-1">
                  <div
                    className="w-2 flex-shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <div className="p-4 sm:p-5 min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-[11px] uppercase tracking-wider px-2 py-0.5 border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                        {catalogEntry?.label || integration.system_type.toUpperCase()}
                      </span>
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                        {integration.name}
                      </h3>
                    </div>

                    {previewEntries.length > 0 && (
                      <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-[var(--ink-secondary)]">
                        {previewEntries.slice(0, 4).map(([k, v]) => (
                          <span key={k} className="truncate max-w-xs">
                            <span className="text-[var(--ink-muted)]">{k}:</span> {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="px-4 py-3 md:py-4 border-t md:border-t-0 md:border-l border-[var(--border-hairline)] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={testingId === integration.id}
                    onClick={() => handleTestConnection(integration)}
                    className="px-3 py-1.5 border border-[var(--border-strong)] hover:border-[var(--hub-supabase)] text-[var(--ink-primary)] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {testingId === integration.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Zap size={12} />
                    )}
                    <span>Testar Conexão</span>
                  </button>

                  {isWritable && supportsOAuth && (
                    <button
                      type="button"
                      onClick={() => handleOAuthConnect(integration.id)}
                      className="px-3 py-1.5 border border-[var(--border-strong)] hover:border-[var(--hub-salesforce)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound size={12} />
                      <span>OAuth2</span>
                    </button>
                  )}

                  {isWritable && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIntegration(integration);
                          setShowForm(true);
                        }}
                        className="px-3 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 size={12} />
                        <span>Editar</span>
                      </button>

                      {deleteConfirmId === integration.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(integration.id)}
                            className="px-3 py-1.5 bg-[var(--state-danger)] text-white font-mono text-[11px] uppercase tracking-wider cursor-pointer"
                          >
                            Sim, Remover
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(null)}
                            className="px-2.5 py-1.5 border border-[var(--border-hairline)] font-mono text-[11px] uppercase text-[var(--ink-secondary)] cursor-pointer"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(integration.id)}
                          className="px-3 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--state-danger)] text-[var(--ink-secondary)] hover:text-[var(--state-danger)] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 size={12} />
                          <span>Excluir</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConnectionTestModal
        modal={testModal}
        onClose={() => setTestModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
