import { z } from 'zod';

export const services = ['identity', 'inventory', 'booking', 'payment'] as const;
export type Service = (typeof services)[number];
export type AppName = Service | 'api-gateway';
const defaults: Record<AppName, number> = {
  'api-gateway': 8080,
  identity: 8081,
  inventory: 8082,
  booking: 8083,
  payment: 8084,
};

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error('Missing configuration ' + name);
  return value;
}

export function profile(): 'dev' | 'test' | 'demo' {
  return z.enum(['dev', 'test', 'demo']).parse(process.env.APP_PROFILE ?? 'dev');
}

export function port(name: AppName): number {
  return z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(process.env.PORT ?? defaults[name]);
}

export function configuredGatewayOriginList(): string[] {
  const value =
    process.env.CORS_ORIGINS ??
    (profile() === 'demo' ? env('CORS_ORIGINS') : 'http://localhost:5173,http://localhost:8080');
  return value.split(',').map((origin) => {
    const parsed = new URL(origin);
    if (
      parsed.origin !== origin ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      (profile() === 'demo' && parsed.protocol !== 'https:')
    ) {
      throw new Error('Invalid origin in CORS_ORIGINS');
    }
    return origin;
  });
}

export function serviceUrl(name: Service): URL {
  const key = name.toUpperCase() + '_URL';
  const url = new URL(
    process.env[key] ?? (profile() === 'demo' ? env(key) : 'http://localhost:' + defaults[name]),
  );
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.pathname !== '/' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error('Invalid upstream configuration ' + key);
  }
  return url;
}

export function connectionUrl(name: string, protocols: string[]): string {
  const value = env(name);
  try {
    if (!protocols.includes(new URL(value).protocol)) throw new Error();
  } catch {
    throw new Error('Invalid connection configuration ' + name);
  }
  return value;
}
