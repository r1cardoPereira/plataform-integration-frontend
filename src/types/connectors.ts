// src/types/connectors.ts

export type ConnectorFieldOption = string | { value: string; label: string };

export interface VisibleWhenRule {
  field: string;
  equals?: string;
  in?: string[];
}

export interface ConnectorFieldSchema {
  name: string;
  label: string;
  type: 'text' | 'url' | 'password' | 'select' | 'json';
  required?: boolean;
  secret?: boolean;
  placeholder?: string;
  default?: string;
  options?: ConnectorFieldOption[];
  help?: string;
  visible_when?: VisibleWhenRule;
}

export interface ConnectorCatalogItem {
  key: string;
  label: string;
  description: string;
  category: string;
  auth_types: string[];
  credential_fields: ConnectorFieldSchema[];
}

export interface RetrySettings {
  max_retries: number;
  retry_backoff_seconds: number;
  dlq_webhook_url: string | null;
}

export interface ConnectorSavePayload extends RetrySettings {
  name: string;
  system_type: string;
  credentials: Record<string, string>;
}

export interface SavedIntegration extends Partial<RetrySettings> {
  id: string;
  name: string;
  system_type: string;
  active?: boolean;
  project_id: string;
  created_at: string;
  credentials?: Record<string, string | undefined>;
}

export interface ConnectorIdentityMeta {
  code: string;
  color: string;
  protocol: string;
}

export const CONNECTOR_COLOR_MAP: Record<string, ConnectorIdentityMeta> = {
  webhook: {
    code: 'HUB-01',
    color: '#E63946',
    protocol: 'HMAC-SHA256 SIGNED DISPATCH',
  },
  supabase: {
    code: 'HUB-02',
    color: '#2A9D8F',
    protocol: 'TENANT-SCOPED REST SYNC',
  },
  slack: {
    code: 'HUB-03',
    color: '#E9C46A',
    protocol: 'STRUCTURED CHANNEL EVENTS',
  },
  salesforce: {
    code: 'HUB-04',
    color: '#457B9D',
    protocol: 'OAUTH2 OBJECT UPSERT',
  },
  sap: {
    code: 'HUB-05',
    color: '#94A3B8',
    protocol: 'IDEMPOTENT ODATA BRIDGE',
  },
};

export function getConnectorMeta(key: string, index = 0): ConnectorIdentityMeta {
  if (CONNECTOR_COLOR_MAP[key]) {
    return CONNECTOR_COLOR_MAP[key];
  }
  return {
    code: `HUB-0${index + 6}`,
    color: '#64748B',
    protocol: 'PLUGGABLE CONNECTOR SDK',
  };
}

export const FALLBACK_CONNECTOR_CATALOG: ConnectorCatalogItem[] = [
  {
    key: 'webhook',
    label: 'HTTP Webhook',
    description:
      'Entrega payloads JSON via HTTP (POST/PUT/PATCH) com Bearer Token, headers customizados e assinatura HMAC-SHA256.',
    category: 'generic',
    auth_types: ['api_key'],
    credential_fields: [
      {
        name: 'url',
        label: 'URL de Destino',
        type: 'url',
        required: true,
        placeholder: 'https://api.destino.com/webhooks/events',
      },
      {
        name: 'http_method',
        label: 'Método HTTP',
        type: 'select',
        default: 'POST',
        options: ['POST', 'PUT', 'PATCH'],
      },
      {
        name: 'token',
        label: 'Bearer Token (Opcional)',
        type: 'password',
        secret: true,
        placeholder: 'tok_live_...',
      },
      {
        name: 'signing_secret',
        label: 'Signing Secret HMAC-SHA256 (Opcional)',
        type: 'password',
        secret: true,
        help: 'Quando informado, envia o header X-Hub-Signature-256: sha256=...',
      },
      {
        name: 'custom_headers',
        label: 'Headers Customizados (JSON opcional)',
        type: 'json',
        placeholder: '{"X-Source": "platform-integration"}',
      },
    ],
  },
  {
    key: 'supabase',
    label: 'Supabase (PostgREST)',
    description:
      'Insere ou faz upsert de eventos transformados diretamente em tabelas PostgreSQL do Supabase do tenant.',
    category: 'database',
    auth_types: ['api_key'],
    credential_fields: [
      {
        name: 'project_url',
        label: 'URL do Projeto Supabase',
        type: 'url',
        required: true,
        placeholder: 'https://seu-projeto.supabase.co',
      },
      {
        name: 'api_key',
        label: 'API Key (service_role ou anon)',
        type: 'password',
        required: true,
        secret: true,
        placeholder: 'eyJhbGciOiJIUzI1NiIs...',
      },
      {
        name: 'table',
        label: 'Tabela de Destino',
        type: 'text',
        required: true,
        placeholder: 'incoming_events',
      },
      {
        name: 'write_mode',
        label: 'Modo de Escrita',
        type: 'select',
        default: 'insert',
        options: [
          { value: 'insert', label: 'INSERT (Novo Registro)' },
          { value: 'upsert', label: 'UPSERT (Merge por Conflito)' },
        ],
      },
      {
        name: 'on_conflict',
        label: 'Coluna de Conflito (Upsert)',
        type: 'text',
        visible_when: { field: 'write_mode', equals: 'upsert' },
        placeholder: 'external_id',
        help: 'Coluna única usada quando o modo de escrita é upsert',
      },
      {
        name: 'schema',
        label: 'Schema PostgreSQL',
        type: 'text',
        default: 'public',
        placeholder: 'public',
      },
    ],
  },
  {
    key: 'slack',
    label: 'Slack',
    description:
      'Envia alertas estruturados em Block Kit para canais Slack via Incoming Webhook.',
    category: 'messaging',
    auth_types: ['api_key'],
    credential_fields: [
      {
        name: 'webhook_url',
        label: 'Incoming Webhook URL',
        type: 'url',
        required: true,
        secret: true,
        placeholder: 'https://hooks.slack.com/services/T000/B000/XXXX',
      },
      {
        name: 'channel_label',
        label: 'Canal de Referência (Opcional)',
        type: 'text',
        placeholder: '#ops-alerts',
        help: 'Apenas informativo para logs e auditoria',
      },
      {
        name: 'title_prefix',
        label: 'Prefixo do Título (Opcional)',
        type: 'text',
        default: 'Hub Event',
        placeholder: 'Order Paid',
      },
    ],
  },
  {
    key: 'salesforce',
    label: 'Salesforce CRM',
    description:
      'Cria sObjects no Salesforce REST API com OAuth 2.0, Refresh Token ou SOAP Login.',
    category: 'crm',
    auth_types: ['api_key', 'oauth2'],
    credential_fields: [
      {
        name: 'auth_strategy',
        label: 'Fluxo de Autenticação',
        type: 'select',
        required: true,
        default: 'oauth_webflow',
        options: [
          { value: 'oauth_webflow', label: 'OAuth 2.0 Web Flow (Connected App)' },
          { value: 'refresh_token', label: 'OAuth 2.0 Refresh Token (App Client)' },
          { value: 'username_password', label: 'Usuário & Senha (SOAP / Password Grant)' },
        ],
        help: 'Escolha como este conector obtém e renova tokens de sessão no Salesforce.',
      },
      {
        name: 'instance_url',
        label: 'Instance URL',
        type: 'url',
        required: true,
        placeholder: 'https://seu-dominio.my.salesforce.com',
      },
      {
        name: 'sobject',
        label: 'sObject de Destino',
        type: 'text',
        default: 'Lead',
        placeholder: 'Lead',
      },
      {
        name: 'api_version',
        label: 'Versão da API',
        type: 'text',
        default: 'v61.0',
        placeholder: 'v61.0',
      },
      {
        name: 'client_id',
        label: 'OAuth Client ID (Consumer Key)',
        type: 'text',
        visible_when: {
          field: 'auth_strategy',
          in: ['oauth_webflow', 'refresh_token', 'username_password'],
        },
        help: 'Obrigatório para OAuth2; em Usuário & Senha, deixe vazio para usar SOAP Login direto.',
      },
      {
        name: 'client_secret',
        label: 'OAuth Client Secret',
        type: 'password',
        secret: true,
        visible_when: {
          field: 'auth_strategy',
          in: ['oauth_webflow', 'refresh_token', 'username_password'],
        },
      },
      {
        name: 'refresh_token',
        label: 'OAuth Refresh Token',
        type: 'password',
        secret: true,
        required: true,
        visible_when: { field: 'auth_strategy', equals: 'refresh_token' },
      },
      {
        name: 'access_token',
        label: 'Access Token (Opcional)',
        type: 'password',
        secret: true,
        visible_when: { field: 'auth_strategy', equals: 'oauth_webflow' },
        help: 'Preenchido automaticamente ao autorizar via botão OAuth2.',
      },
      {
        name: 'username',
        label: 'Usuário Salesforce',
        type: 'text',
        required: true,
        visible_when: { field: 'auth_strategy', equals: 'username_password' },
      },
      {
        name: 'password',
        label: 'Senha + Security Token',
        type: 'password',
        secret: true,
        required: true,
        visible_when: { field: 'auth_strategy', equals: 'username_password' },
      },
    ],
  },
  {
    key: 'sap',
    label: 'SAP ERP (OData / RFC)',
    description:
      'Integra eventos com SAP Gateway OData (CSRF handshake + Basic Auth) ou módulos RFC.',
    category: 'erp',
    auth_types: ['api_key', 'oauth2'],
    credential_fields: [
      {
        name: 'connection_type',
        label: 'Modo de Conexão',
        type: 'select',
        required: true,
        default: 'odata',
        options: [
          { value: 'odata', label: 'SAP Gateway OData (REST + CSRF)' },
          { value: 'rfc', label: 'SAP RFC (Módulo Binário)' },
        ],
      },
      {
        name: 'base_url',
        label: 'Base URL (OData)',
        type: 'url',
        required: true,
        visible_when: { field: 'connection_type', equals: 'odata' },
        placeholder: 'https://sap-gateway.empresa.com/sap/opu/odata/sap',
      },
      {
        name: 'service_endpoint',
        label: 'Service Endpoint (OData)',
        type: 'text',
        required: true,
        visible_when: { field: 'connection_type', equals: 'odata' },
        placeholder: 'ZEVENT_INGESTION_SRV/EventSet',
      },
      {
        name: 'function_module',
        label: 'Function Module (RFC)',
        type: 'text',
        required: true,
        visible_when: { field: 'connection_type', equals: 'rfc' },
        placeholder: 'Z_RFC_INGEST_EVENT',
      },
      { name: 'username', label: 'Usuário SAP', type: 'text' },
      { name: 'password', label: 'Senha SAP', type: 'password', secret: true },
    ],
  },
];
