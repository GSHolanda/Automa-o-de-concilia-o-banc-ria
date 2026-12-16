import type { SmtpConfig } from '@concilia/core';
import nodemailer from 'nodemailer';
import { scrubSecret } from '../security/secrets';
import { resolveSafeAddress, SafeFetchError } from './http';

const TIMEOUT_MS = 10_000;

export class SmtpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmtpError';
  }
}

/**
 * Opções do transporte para o endereço já conferido; TLS valida o nome original.
 * Sem TLS direto, STARTTLS é obrigatório: um intermediário que suprima o anúncio de STARTTLS não recebe a
 * senha em claro. Só a liberação de desenvolvimento (servidores locais de teste) dispensa a exigência.
 */
export function smtpTransportOptions(config: SmtpConfig, secret: string | null, address: string, allowPrivate: boolean) {
  return {
    host: address,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure && !allowPrivate,
    ...(config.user ? { auth: { user: config.user, pass: secret ?? '' } } : {}),
    tls: { servername: config.host },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  };
}

/** Transporte SMTP para o endereço conferido (mesma proteção do safeFetch). */
async function transportFor(config: SmtpConfig, secret: string | null, allowPrivate: boolean) {
  const target = await resolveSafeAddress(config.host, allowPrivate);
  return nodemailer.createTransport(smtpTransportOptions(config, secret, target.address, allowPrivate));
}

function smtpMessage(error: unknown, secret: string | null): string {
  if (error instanceof SafeFetchError) return error.message;
  const code = (error as { code?: string; responseCode?: number })?.code;
  const responseCode = (error as { responseCode?: number })?.responseCode;
  const detail = [code, responseCode].filter(Boolean).join(' ');
  return scrubSecret(`Falha no servidor SMTP${detail ? ` (${detail})` : ''}.`, secret);
}

/** Verificação real: conecta, negocia e autentica no servidor SMTP. */
export async function verifySmtp(config: SmtpConfig, secret: string | null, allowPrivate: boolean): Promise<void> {
  try {
    const transport = await transportFor(config, secret, allowPrivate);
    try {
      await transport.verify();
    } finally {
      transport.close();
    }
  } catch (error) {
    throw new SmtpError(smtpMessage(error, secret));
  }
}

export async function sendSmtp(
  config: SmtpConfig,
  secret: string | null,
  allowPrivate: boolean,
  message: { to: string[]; subject: string; text: string },
): Promise<void> {
  try {
    const transport = await transportFor(config, secret, allowPrivate);
    try {
      await transport.sendMail({ from: config.from, to: message.to, subject: message.subject, text: message.text });
    } finally {
      transport.close();
    }
  } catch (error) {
    throw new SmtpError(smtpMessage(error, secret));
  }
}
