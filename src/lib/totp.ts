/**
 * Two-factor codes (TOTP, RFC 6238): the 6-digit codes authenticator apps show. 1Key works them out from the
 * setup key a site gives you ("can't scan the code? enter this key"). An otpauth:// link pasted instead works too.
 */
export interface TotpConfig {
  secret: Uint8Array<ArrayBuffer>;
  digits: number;
  period: number;
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512';
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(text: string): Uint8Array<ArrayBuffer> | null {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (!clean || /[^A-Z2-7]/.test(clean)) return null;
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    value = (value << 5) | BASE32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return bytes.length ? new Uint8Array(bytes) : null;
}

/** Reads a setup key or an otpauth:// link. Returns null if it isn't one. */
export function parseTotp(input: string): TotpConfig | null {
  const text = input.trim();
  if (!text) return null;
  if (/^otpauth:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const secret = base32Decode(url.searchParams.get('secret') ?? '');
      if (!secret) return null;
      const algorithm = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase().replace('SHA', 'SHA-') as TotpConfig['algorithm'];
      return {
        secret,
        digits: Number(url.searchParams.get('digits')) || 6,
        period: Number(url.searchParams.get('period')) || 30,
        algorithm: ['SHA-1', 'SHA-256', 'SHA-512'].includes(algorithm) ? algorithm : 'SHA-1',
      };
    } catch {
      return null;
    }
  }
  const secret = base32Decode(text);
  return secret && secret.length >= 10 ? { secret, digits: 6, period: 30, algorithm: 'SHA-1' } : null;
}

/** The code for a moment in time (default now). */
export async function totpCode(config: TotpConfig, at = Date.now()): Promise<string> {
  const counter = Math.floor(at / 1000 / config.period);
  const message = new ArrayBuffer(8);
  const view = new DataView(message);
  view.setUint32(0, Math.floor(counter / 2 ** 32));
  view.setUint32(4, counter >>> 0);
  const key = await crypto.subtle.importKey('raw', config.secret, { name: 'HMAC', hash: config.algorithm }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
  const offset = mac[mac.length - 1] & 15;
  const binary = ((mac[offset] & 127) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 10 ** config.digits).padStart(config.digits, '0');
}

/** Seconds until the code changes. */
export function secondsLeft(config: TotpConfig, at = Date.now()): number {
  return config.period - (Math.floor(at / 1000) % config.period);
}
