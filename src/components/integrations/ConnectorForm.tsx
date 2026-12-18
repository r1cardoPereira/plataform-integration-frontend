// src/components/integrations/ConnectorForm.tsx
import React, { useRef, useState } from 'react';
import { Loader2, Save, X, AlertCircle } from 'lucide-react';
import {
  ConnectorCatalogItem,
  ConnectorFieldOption,
  ConnectorFieldSchema,
  type ConnectorSavePayload,
  SavedIntegration,
  getConnectorMeta,
} from '@/types/connectors';

interface ConnectorFormProps {
  catalog: ConnectorCatalogItem[];
  editingIntegration: SavedIntegration | null;
  submitting: boolean;
  onSubmit: (payload: ConnectorSavePayload) => Promise<void>;
  onCancel: () => void;
}

const MASK_PLACEHOLDER = '••••••••';

function normalizeOption(opt: ConnectorFieldOption): { value: string; label: string } {
  return typeof opt === 'string' ? { value: opt, label: opt } : opt;
}

function isFieldVisible(
  field: ConnectorFieldSchema,
  values: Record<string, string>,
): boolean {
  if (!field.visible_when) return true;
  const current = values[field.visible_when.field] ?? '';
  if (field.visible_when.equals !== undefined) {
    return current === field.visible_when.equals;
  }
  if (field.visible_when.in !== undefined) {
    return field.visible_when.in.includes(current);
  }
  return true;
}

function buildInitialCredentials(
  connector: ConnectorCatalogItem | undefined,
  editingIntegration: SavedIntegration | null,
): Record<string, string> {
  const initial: Record<string, string> = {};
  if (!connector) return initial;

  const existing = editingIntegration?.credentials || {};
  connector.credential_fields.forEach((field) => {
    const existingVal = existing[field.name];
    if (existingVal !== undefined && existingVal !== null && existingVal !== '') {
      initial[field.name] = String(existingVal);
    } else if (field.default !== undefined) {
      initial[field.name] = field.default;
    } else {
      initial[field.name] = '';
    }
  });

  if (
    editingIntegration?.system_type === 'salesforce' &&
    !existing.auth_strategy
  ) {
    if (existing.username) {
      initial.auth_strategy = 'username_password';
    } else if (existing.refresh_token) {
      initial.auth_strategy = 'refresh_token';
    } else {
      initial.auth_strategy = 'oauth_webflow';
    }
  }

  return initial;
}

export function ConnectorForm({
  catalog,
  editingIntegration,
  submitting,
  onSubmit,
  onCancel,
}: ConnectorFormProps) {
  const initialKey = editingIntegration?.system_type || catalog[0]?.key || 'webhook';
  const [selectedKey, setSelectedKey] = useState<string>(initialKey);
  const [name, setName] = useState<string>(editingIntegration?.name || '');

  const activeConnector = catalog.find((item) => item.key === selectedKey) || catalog[0];

  const [credValues, setCredValues] = useState<Record<string, string>>(() =>
    buildInitialCredentials(activeConnector, editingIntegration),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [maxRetries, setMaxRetries] = useState(String(editingIntegration?.max_retries ?? 0));
  const [backoff, setBackoff] = useState(String(editingIntegration?.retry_backoff_seconds ?? 30));
  const [dlqUrl, setDlqUrl] = useState(editingIntegration?.dlq_webhook_url ?? '');
  const resilienceSection = useRef<HTMLDetailsElement>(null);

  const showRetrySettings = () => {
    if (resilienceSection.current) resilienceSection.current.open = true;
  };

  const handleSelectConnector = (key: string) => {
    if (editingIntegration) return;
    setSelectedKey(key);
    const nextConnector = catalog.find((item) => item.key === key);
    setCredValues(buildInitialCredentials(nextConnector, null));
    setValidationError(null);
  };

  const handleFieldChange = (fieldName: string, value: string) => {
    setCredValues((prev) => ({ ...prev, [fieldName]: value }));
  };

  const visibleFields = activeConnector
    ? activeConnector.credential_fields.filter((field) => isFieldVisible(field, credValues))
    : [];

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!name.trim()) {
      setValidationError('Informe um nome identificador para a conexão.');
      return;
    }

    for (const field of visibleFields) {
      const val = (credValues[field.name] || '').trim();
      if (field.required && !val && !(editingIntegration && field.secret)) {
        setValidationError(`O campo obrigatório "${field.label}" precisa ser preenchido.`);
        return;
      }
      if (field.type === 'json' && val) {
        try {
          const parsed = JSON.parse(val);
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            setValidationError(`O campo "${field.label}" deve conter um objeto JSON válido.`);
            return;
          }
        } catch {
          setValidationError(`JSON inválido no campo "${field.label}".`);
          return;
        }
      }
    }

    const cleanedCredentials: Record<string, string> = {};
    visibleFields.forEach((field) => {
      const trimmed = (credValues[field.name] || '').trim();
      if (trimmed !== '') {
        cleanedCredentials[field.name] = trimmed;
      }
    });

    const retries = Number(maxRetries);
    const backoffSeconds = Number(backoff);
    const webhook = dlqUrl.trim();

    let retryError;
    if (!maxRetries.trim() || !Number.isInteger(retries) || retries < 0 || retries > 10) {
      retryError = 'Informe um número inteiro de novas tentativas entre 0 e 10.';
    } else if (!backoff.trim() || !Number.isInteger(backoffSeconds) || backoffSeconds < 1 || backoffSeconds > 3600) {
      retryError = 'Informe um intervalo inicial inteiro entre 1 e 3600 segundos.';
    } else if (webhook && (!/^https?:\/\//i.test(webhook) || !URL.canParse(webhook))) {
      retryError = 'Informe uma URL HTTP ou HTTPS para o webhook da DLQ.';
    }
    if (retryError) {
      showRetrySettings();
      setValidationError(retryError);
      return;
    }

    await onSubmit({
      name: name.trim(),
      system_type: activeConnector?.key || selectedKey,
      credentials: cleanedCredentials,
      max_retries: retries,
      retry_backoff_seconds: backoffSeconds,
      dlq_webhook_url: webhook || null,
    });
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-6"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h3 className="font-mono text-xs tracking-widest uppercase text-[var(--ink-primary)]">
            {editingIntegration ? 'EDITAR CONEXÃO DE SAÍDA' : 'NOVA CONEXÃO DE SAÍDA'}
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Formulário gerado dinamicamente pelo catálogo{' '}
            <code className="font-mono">/api/v1/connectors</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Fechar formulário"
          className="p-1.5 border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Connector Selector */}
      <div>
        <span className="block font-mono text-[11px] tracking-widest uppercase text-[var(--ink-secondary)] mb-2.5">
          TIPO DE CONECTOR
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {catalog.map((connector, idx) => {
            const meta = getConnectorMeta(connector.key, idx);
            const isSelected = connector.key === selectedKey;
            const disabled = Boolean(editingIntegration) && !isSelected;

            return (
              <button
                key={connector.key}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectConnector(connector.key)}
                className={`text-left border p-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--ink-primary)] bg-[var(--bg-elevated)]'
                    : disabled
                      ? 'border-[var(--border-hairline)] opacity-40 cursor-not-allowed'
                      : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-[var(--bg-ground)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[var(--ink-primary)]">
                    <span className="w-2.5 h-2.5 inline-block" style={{ backgroundColor: meta.color }} />
                    {meta.code}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                    {connector.category}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[var(--ink-primary)]">
                  {connector.label}
                </div>
              </button>
            );
          })}
        </div>
        {activeConnector?.description && (
          <p className="mt-2.5 text-xs text-[var(--ink-secondary)]">
            {activeConnector.description}
          </p>
        )}
      </div>

      {/* Connection Name */}
      <div>
        <label
          htmlFor="integration-name"
          className="block font-mono text-[11px] tracking-widest uppercase text-[var(--ink-secondary)] mb-1.5"
        >
          NOME IDENTIFICADOR *
        </label>
        <input
          id="integration-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`Ex: ${activeConnector?.label || 'Webhook'} Produção`}
          className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-primary)] outline-none"
        />
      </div>

      {/* Schema-Driven Conditional Credential Fields */}
      {activeConnector && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-hairline)]">
          {visibleFields.map((field) => {
            const inputId = `cred-${activeConnector.key}-${field.name}`;
            const currentValue = credValues[field.name] ?? '';
            const isMaskedEdit =
              Boolean(editingIntegration) &&
              field.secret &&
              currentValue === MASK_PLACEHOLDER;
            const spanFull =
              field.type === 'json' ||
              field.name === 'auth_strategy' ||
              field.name === 'connection_type';

            return (
              <div key={field.name} className={spanFull ? 'md:col-span-2' : ''}>
                <label
                  htmlFor={inputId}
                  className="flex items-center justify-between font-mono text-[11px] tracking-wider uppercase text-[var(--ink-secondary)] mb-1.5"
                >
                  <span>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </span>
                  {field.secret && (
                    <span className="text-[10px] text-[var(--ink-muted)]">AES-256-GCM</span>
                  )}
                </label>

                {field.type === 'select' && field.options ? (
                  <select
                    id={inputId}
                    value={
                      currentValue ||
                      field.default ||
                      normalizeOption(field.options[0]).value
                    }
                    onChange={(e) => handleFieldChange(field.name, e.target.value)}
                    className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--ink-primary)] outline-none"
                  >
                    {field.options.map((rawOpt) => {
                      const opt = normalizeOption(rawOpt);
                      return (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      );
                    })}
                  </select>
                ) : field.type === 'json' ? (
                  <textarea
                    id={inputId}
                    rows={3}
                    value={currentValue}
                    onChange={(e) => handleFieldChange(field.name, e.target.value)}
                    placeholder={field.placeholder || '{}'}
                    className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-primary)] outline-none"
                  />
                ) : (
                  <input
                    id={inputId}
                    type={
                      field.type === 'password'
                        ? 'password'
                        : field.type === 'url'
                          ? 'url'
                          : 'text'
                    }
                    value={currentValue}
                    onChange={(e) => handleFieldChange(field.name, e.target.value)}
                    placeholder={
                      isMaskedEdit
                        ? 'Segredo armazenado (deixe igual ou digite novo valor)'
                        : field.placeholder || ''
                    }
                    className="w-full bg-[var(--bg-ground)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-primary)] outline-none"
                  />
                )}

                {field.help && (
                  <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{field.help}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <details ref={resilienceSection} className="border border-[var(--border-hairline)] bg-[var(--bg-ground)]">
        <summary className="cursor-pointer px-4 py-3 font-mono text-xs font-semibold tracking-wider text-[var(--ink-primary)]">
          Resiliência &amp; DLQ
        </summary>
        <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] p-4 md:grid-cols-2">
          <div>
            <label htmlFor="integration-max-retries" className="block text-xs text-[var(--ink-secondary)] mb-1.5">
              Máximo de novas tentativas
            </label>
            <input
              id="integration-max-retries" type="number" min={0} max={10} step={1} required
              value={maxRetries} onChange={(e) => setMaxRetries(e.target.value)} onInvalid={showRetrySettings}
              aria-describedby="integration-max-retries-help"
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]"
            />
            <p id="integration-max-retries-help" className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              De 0 a 10. Use 0 para desativar as novas tentativas automáticas.
            </p>
          </div>
          <div>
            <label htmlFor="integration-retry-backoff" className="block text-xs text-[var(--ink-secondary)] mb-1.5">
              Intervalo inicial (segundos)
            </label>
            <input
              id="integration-retry-backoff" type="number" min={1} max={3600} step={1} required
              value={backoff} onChange={(e) => setBackoff(e.target.value)} onInvalid={showRetrySettings}
              aria-describedby="integration-retry-backoff-help"
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]"
            />
            <p id="integration-retry-backoff-help" className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              De 1 a 3600 segundos. O intervalo aumenta a cada nova tentativa.
            </p>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="integration-dlq-url" className="block text-xs text-[var(--ink-secondary)] mb-1.5">
              URL do webhook da DLQ (opcional)
            </label>
            <input
              id="integration-dlq-url" type="url" value={dlqUrl}
              onChange={(e) => setDlqUrl(e.target.value)} onInvalid={showRetrySettings}
              aria-describedby="integration-dlq-url-help"
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)]"
            />
            <p id="integration-dlq-url-help" className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              Recebe um aviso quando um evento entra na fila de falhas. Deixe em branco para desativar o aviso.
            </p>
          </div>
        </div>
      </details>

      {validationError && (
        <div role="alert" className="border border-[var(--state-danger)] bg-[var(--bg-ground)] p-3 flex items-center gap-2 text-xs text-[var(--state-danger)]">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 border border-[var(--border-strong)] font-mono text-xs uppercase tracking-wider text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2 bg-[var(--bg-inverted)] text-[var(--ink-inverted)] hover:opacity-90 disabled:opacity-50 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
        >
          {submitting ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>{editingIntegration ? 'Atualizar Conexão' : 'Salvar Conexão'}</span>
        </button>
      </div>
    </form>
  );
}
