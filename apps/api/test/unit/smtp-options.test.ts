import { describe, expect, it } from 'vitest';
import { smtpTransportOptions } from '../../src/integrations/smtp';

const base = { host: 'smtp.exemplo.test', port: 587, secure: false, user: 'envio', from: 'avisos@exemplo.test' };

describe('opções do transporte SMTP', () => {
  it('exige TLS (STARTTLS) quando a conexão não começa cifrada: a senha nunca trafega em claro', () => {
    const options = smtpTransportOptions(base, 'segredo-ficticio', '203.0.113.10', false);
    expect(options).toMatchObject({ host: '203.0.113.10', requireTLS: true, tls: { servername: 'smtp.exemplo.test' } });
  });

  it('com TLS direto (porta 465) não precisa de STARTTLS', () => {
    const options = smtpTransportOptions({ ...base, port: 465, secure: true }, 'segredo-ficticio', '203.0.113.10', false);
    expect(options).toMatchObject({ secure: true, requireTLS: false });
  });

  it('somente com a liberação de desenvolvimento aceita servidor local sem TLS', () => {
    const options = smtpTransportOptions(base, 'segredo-ficticio', '127.0.0.1', true);
    expect(options.requireTLS).toBe(false);
  });
});
