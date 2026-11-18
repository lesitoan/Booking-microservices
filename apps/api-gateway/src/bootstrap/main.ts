import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { serviceUrl } from '../../../../packages/technical/config';

import { mountProxy } from '../routing/proxy';

void run('api-gateway', async server => {
  const close = mountProxy(server);
  const upstreams = (['identity', 'inventory', 'booking', 'payment'] as const).map(serviceUrl);
  return {
    close: async () => close(),
    ready: async () => {
      const checks = await Promise.allSettled(upstreams.map(async url => {
        const result = await fetch(new URL('/health/ready', url), { signal: AbortSignal.timeout(1600) });
        await result.body?.cancel();
        return result.ok;
      }));
      return checks.every(check => check.status === 'fulfilled' && check.value);
    },
  };
}, 'raw').catch(error => startupFailure('api-gateway', error));
