import { createSampler } from './sampler.js';

export const inject = ['webServer'];
export const routePath = '/_dsh-win-sysmon/v1/snapshot';

function json(data, status = 200, headers) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

export function snapshotRoute(sampler) {
  return {
    kind: 'exact',
    path: routePath,
    auth: 'required',
    async resource(request, peer) {
      if (peer?.principal?.kind !== 'owner') return json({ error: 'forbidden' }, 403);
      if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
      try {
        return json(await sampler.read());
      } catch {
        return json({ error: 'unavailable' }, 503);
      }
    },
  };
}

export function apply(ctx) {
  ctx.effect(() => {
    const sampler = createSampler();
    const unregister = ctx.webServer.register(snapshotRoute(sampler));
    return () => {
      try { unregister(); } finally { sampler.dispose(); }
    };
  });
}
