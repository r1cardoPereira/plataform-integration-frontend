// src/pages/Integrations.spec.tsx
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { Integrations } from './Integrations';
import { expect, test, vi, beforeEach } from 'vitest';
import { api } from '@/api/api';
import { FALLBACK_CONNECTOR_CATALOG } from '@/types/connectors';

vi.mock('@/api/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

let mockRole = 'master_admin';

vi.mock('@/store/authStore', () => ({
  useAuthStore: () => ({
    activeProjectId: 'project-999',
    user: { role: mockRole },
  }),
}));

const mockIntegrations = [
  {
    id: 'conn_1',
    name: 'Salesforce Prod CRM',
    system_type: 'salesforce',
    project_id: 'project-999',
    created_at: new Date().toISOString(),
    credentials: { instance_url: 'https://prod.salesforce.com' },
  },
  {
    id: 'conn_2',
    name: 'Webhook Slack Alertas',
    system_type: 'webhook',
    project_id: 'project-999',
    created_at: new Date().toISOString(),
    credentials: { url: 'https://hooks.slack.com/services/abc' },
  },
  {
    id: 'conn_other_project',
    name: 'Outro Projeto Webhook',
    system_type: 'webhook',
    project_id: 'project-777',
    created_at: new Date().toISOString(),
  },
];

beforeEach(() => {
  mockRole = 'master_admin';
  vi.clearAllMocks();
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === '/api/v1/connectors') {
      return { data: FALLBACK_CONNECTOR_CATALOG };
    }
    return { data: mockIntegrations };
  });
  vi.stubGlobal('confirm', () => true);
  vi.stubGlobal('alert', vi.fn());
});

test('renderiza as conexões de saída e permite filtrá-las pelo projeto ativo', async () => {
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Salesforce Prod CRM')).toBeInTheDocument();
  });

  expect(screen.getByText('Webhook Slack Alertas')).toBeInTheDocument();
  expect(screen.queryByText('Outro Projeto Webhook')).not.toBeInTheDocument();
});

test('carrega catálogo dinâmico de conectores e exibe campos do Supabase e Slack no formulário', async () => {
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Nova Conexão')).toBeInTheDocument();
  });

  fireEvent.click(screen.getByText('Nova Conexão'));

  expect(screen.getByText('Supabase (PostgREST)')).toBeInTheDocument();
  expect(screen.getByText('Slack')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Supabase (PostgREST)'));
  expect(screen.getByLabelText(/Tabela de Destino/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/URL do Projeto Supabase/i)).toBeInTheDocument();

  fireEvent.click(screen.getByText('Slack'));
  expect(screen.getByLabelText(/Incoming Webhook URL/i)).toBeInTheDocument();
});

test('exibe os 3 fluxos de autenticacao do Salesforce e alterna campos condicionalmente', async () => {
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Nova Conexão')).toBeInTheDocument();
  });

  fireEvent.click(screen.getByText('Nova Conexão'));
  fireEvent.click(screen.getByRole('button', { name: /Salesforce CRM/i }));

  const authSelect = screen.getByLabelText(/Fluxo de Autenticação/i) as HTMLSelectElement;
  expect(authSelect.value).toBe('oauth_webflow');
  expect(screen.getByLabelText(/Access Token/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/OAuth Refresh Token/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Usuário Salesforce/i)).not.toBeInTheDocument();

  fireEvent.change(authSelect, { target: { value: 'refresh_token' } });
  expect(screen.getByLabelText(/OAuth Refresh Token/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/Access Token/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Usuário Salesforce/i)).not.toBeInTheDocument();

  fireEvent.change(authSelect, { target: { value: 'username_password' } });
  expect(screen.getByLabelText(/Usuário Salesforce/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Senha \+ Security Token/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/OAuth Refresh Token/i)).not.toBeInTheDocument();
});

test('simula o teste de handshake de uma conexão de saída', async () => {
  vi.mocked(api.post).mockResolvedValue({
    data: {
      success: true,
      message: 'Handshake verificado com sucesso!',
      latency_ms: 45,
      tested_at: new Date().toISOString(),
    },
  });
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Salesforce Prod CRM')).toBeInTheDocument();
  });

  const testButtons = screen.getAllByText('Testar Conexão');
  expect(testButtons.length).toBe(2);

  fireEvent.click(testButtons[0]);

  await waitFor(() => {
    expect(api.post).toHaveBeenCalledWith('/api/v1/integrations/conn_1/test');
    expect(screen.getByText('Canal Conectado com Sucesso')).toBeInTheDocument();
  });
});

test('permite excluir uma conexão de saída', async () => {
  vi.mocked(api.delete).mockResolvedValue({ data: { success: true } });
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Salesforce Prod CRM')).toBeInTheDocument();
  });

  const deleteButtons = screen.getAllByText('Excluir');
  fireEvent.click(deleteButtons[0]);

  const confirmBtn = screen.getByText('Sim, Remover');
  fireEvent.click(confirmBtn);

  await waitFor(() => {
    expect(api.delete).toHaveBeenCalledWith('/api/v1/integrations/conn_1');
  });
});

test('exibe alerta de leitura e oculta botoes de criacao/edicao/exclusao para perfil operador', async () => {
  mockRole = 'regular';
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Acesso de Leitura Ativo.')).toBeInTheDocument();
  });

  expect(screen.queryByText('Nova Conexão')).not.toBeInTheDocument();
  expect(screen.queryByText('Editar')).not.toBeInTheDocument();
  expect(screen.queryByText('Excluir')).not.toBeInTheDocument();
});

test('permite criar/editar para perfil admin_customer', async () => {
  mockRole = 'admin_customer';
  render(<Integrations />);

  await waitFor(() => {
    expect(screen.getByText('Salesforce Prod CRM')).toBeInTheDocument();
  });

  expect(screen.queryByText('Acesso de Leitura Ativo.')).not.toBeInTheDocument();
  expect(screen.getAllByText('Excluir').length).toBeGreaterThan(0);
});

const dlqUrl = 'https://dlq.example.test/order-events';

async function openNewWebhook() {
  render(<Integrations />);
  fireEvent.click(await screen.findByRole('button', { name: 'Nova Conexão' }));
  fireEvent.change(screen.getByLabelText(/nome identificador/i), { target: { value: 'Pedidos Norte' } });
  fireEvent.change(screen.getByLabelText(/URL de Destino/i), { target: { value: 'https://sink.example.test/orders' } });
}

test('cria conexão com limites de retry e webhook DLQ fora das credenciais', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: {} });
  await openNewWebhook();
  const summary = screen.getByText('Resiliência & DLQ');
  expect(summary.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(summary);
  const retries = screen.getByLabelText('Máximo de novas tentativas');
  const interval = screen.getByLabelText('Intervalo inicial (segundos)');
  const url = screen.getByLabelText('URL do webhook da DLQ (opcional)');
  expect(retries).toHaveValue(0);
  expect(interval).toHaveValue(30);
  fireEvent.change(retries, { target: { value: '10' } });
  fireEvent.change(interval, { target: { value: '3600' } });
  fireEvent.change(url, { target: { value: dlqUrl } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Conexão' }));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/v1/integrations', {
    integration: {
      name: 'Pedidos Norte', system_type: 'webhook', project_id: 'project-999',
      credentials: { url: 'https://sink.example.test/orders', http_method: 'POST' },
      max_retries: 10, retry_backoff_seconds: 3600, dlq_webhook_url: dlqUrl,
    },
  }));
});

test('envia os padrões da API ao salvar sem abrir a seção opcional', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: {} });
  await openNewWebhook();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Conexão' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/v1/integrations', {
    integration: expect.objectContaining({
      max_retries: 0, retry_backoff_seconds: 30, dlq_webhook_url: null,
    }),
  }));
});

test('carrega retry e DLQ existentes e permite limpar o webhook ao editar', async () => {
  vi.mocked(api.patch).mockResolvedValue({ data: {} });
  vi.mocked(api.get).mockImplementation(async (url: string) => ({
    data: url === '/api/v1/connectors' ? FALLBACK_CONNECTOR_CATALOG : [{
      ...mockIntegrations[1], max_retries: 4, retry_backoff_seconds: 120, dlq_webhook_url: dlqUrl,
    }],
  }));
  render(<Integrations />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
  fireEvent.click(screen.getByText('Resiliência & DLQ'));
  const retries = screen.getByLabelText('Máximo de novas tentativas');
  const interval = screen.getByLabelText('Intervalo inicial (segundos)');
  const url = screen.getByLabelText('URL do webhook da DLQ (opcional)');
  expect(retries).toHaveValue(4);
  expect(interval).toHaveValue(120);
  expect(url).toHaveValue(dlqUrl);
  fireEvent.change(retries, { target: { value: '0' } });
  fireEvent.change(interval, { target: { value: '1' } });
  fireEvent.change(url, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar Conexão' }));

  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/v1/integrations/conn_2', {
    integration: expect.objectContaining({ max_retries: 0, retry_backoff_seconds: 1, dlq_webhook_url: null }),
  }));
});

test.each([
  ['Máximo de novas tentativas', '', 'entre 0 e 10'],
  ['Máximo de novas tentativas', '-1', 'entre 0 e 10'],
  ['Máximo de novas tentativas', '11', 'entre 0 e 10'],
  ['Máximo de novas tentativas', '2.5', 'entre 0 e 10'],
  ['Intervalo inicial (segundos)', '0', 'entre 1 e 3600'],
  ['Intervalo inicial (segundos)', '3601', 'entre 1 e 3600'],
  ['URL do webhook da DLQ (opcional)', 'ftp://dlq.example.test/orders', 'URL HTTP ou HTTPS'],
])('impede envio de %s inválido (%s)', async (label, value, errorText) => {
  await openNewWebhook();
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  const form = input.closest('form');
  if (!form) throw new Error('Formulário ausente');
  fireEvent.submit(form);
  expect(screen.getByRole('alert')).toHaveTextContent(errorText);
  expect(input.closest('details')).toHaveAttribute('open');
  expect(api.post).not.toHaveBeenCalled();
});
