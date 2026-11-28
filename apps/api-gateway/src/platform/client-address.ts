import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';
import { ApiError } from './http';

export function normalizeIp(value: string): string | undefined {
  const address = value.toLowerCase();
  if (isIP(address) === 4) return address;
  if (isIP(address) === 6 && !address.includes('%')) {
    const canonical = new URL('http://[' + address + ']').hostname.slice(1, -1);
    const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
    if (mapped) {
      const high = Number.parseInt(mapped[1], 16);
      const low = Number.parseInt(mapped[2], 16);
      return [high >> 8, high & 255, low >> 8, low & 255].join('.');
    }
    return canonical;
  }
  return undefined;
}

export function forwardingSecret(): string | undefined {
  const secret = process.env.WEB_IP_FORWARDING_SECRET;
  if (secret && secret.length < 32) {
    throw new Error('Invalid configuration WEB_IP_FORWARDING_SECRET');
  }
  return secret || undefined;
}

export function clientAddress(request: Request, secret: string | undefined) {
  const signature = request.get('X-Booking-Client-Signature');
  if (signature) {
    const ip = request.get('X-Booking-Client-IP') ?? '';
    const timestamp = request.get('X-Booking-Client-Time') ?? '';
    const protocol = request.get('X-Booking-Client-Proto') ?? '';
    const address = normalizeIp(ip);
    if (
      !secret || !address || !/^\d{13}$/.test(timestamp) ||
      Math.abs(Date.now() - Number(timestamp)) > 60000 ||
      !['https', 'http'].includes(protocol) || !/^[a-f0-9]{64}$/.test(signature)
    ) {
      throw new ApiError(400, 'INVALID_FORWARDED_IP', 'Invalid forwarded client identity.');
    }
    const payload = ['v1', ip, timestamp, request.method, request.originalUrl, protocol].join('\n');
    const expected = createHmac('sha256', secret).update(payload).digest();
    if (!timingSafeEqual(Buffer.from(signature, 'hex'), expected)) {
      throw new ApiError(400, 'INVALID_FORWARDED_IP', 'Invalid forwarded client identity.');
    }
    return { ip: address, protocol };
  }
  return {
    ip: normalizeIp(request.ip ?? request.socket.remoteAddress ?? '') ?? 'unknown',
    protocol: request.secure ? 'https' : 'http',
  };
}
