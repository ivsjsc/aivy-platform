const prefix = '/aivy-gateway';
const apiPrefix = '/functions/v1' + prefix;
const maxBytes = 2 * 1024 * 1024;
const requestHeaders = ['authorization', 'cookie', 'content-type', 'origin', 'user-agent'];
const responseHeaders = ['content-type', 'cache-control', 'access-control-allow-origin', 'access-control-allow-credentials', 'access-control-allow-methods', 'access-control-allow-headers', 'vary', 'retry-after'];
export async function handleHttp(request, app) {
  const url = new URL(request.url);
  let path = url.pathname;
  if (path.startsWith(apiPrefix + '/')) path = path.slice(apiPrefix.length);
  else if (path.startsWith(prefix + '/')) path = path.slice(prefix.length);
  // Scope the function to the intended API; never serve filesystem or catch-all HTML.
  if (path !== '/health' && !path.startsWith('/v1/')) return Response.json({error:'Not found'}, {status:404});
  const headers = {};
  for (const name of requestHeaders) { const value = request.headers.get(name); if (value) headers[name] = value; }
  for (const name of ['access-control-request-method','access-control-request-headers']) { const value=request.headers.get(name); if(value)headers[name]=value; }
  let payload;
  if (!['GET','HEAD','OPTIONS'].includes(request.method)) {
    if (Number(request.headers.get('content-length')) > maxBytes) return Response.json({error:'Request too large'}, {status:413});
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength > maxBytes) return Response.json({error:'Request too large'}, {status:413});
    if(data.byteLength) payload = new TextDecoder().decode(data);
    else delete headers['content-type'];
  }
  const result = await app.inject({method: request.method, url: path + url.search, headers, payload});
  const outgoing = new Headers({'cache-control':'no-store'});
  for (const name of responseHeaders) { const value = result.headers[name]; if(value)outgoing.set(name, String(value)); }
  const cookies=result.headers['set-cookie'];
  for(const cookie of (Array.isArray(cookies) ? cookies : cookies ? [cookies] : [])) outgoing.append('set-cookie',cookie);
  return new Response([204, 304].includes(result.statusCode) || request.method === 'HEAD' ? null : result.body, {status:result.statusCode, headers:outgoing});
}

// The hosted Deno Node HTTP shim can return an empty LightMyRequest payload
// although Fastify serialized JSON successfully. Capture it at the onSend
// boundary instead of depending on ServerResponse stream internals.
export function createInjectionAdapter(app) {
  const captured = new Map();
  app.addHook('onSend', async (request, reply, payload) => {
    const id = request.headers['x-aivy-internal-inject-id'];
    if (typeof id === 'string' && captured.has(id)) {
      captured.set(id,{body:typeof payload === 'string' ? payload : payload == null ? '' : new TextDecoder().decode(payload)});
    }
    return payload;
  });
  return {
    async inject(request) {
      const id=crypto.randomUUID();
      captured.set(id,null);
      try {
        const result=await app.inject({...request,headers:{...request.headers,'x-aivy-internal-inject-id':id}});
        const body=captured.get(id)?.body ?? result.body ?? '';
        return {statusCode:result.statusCode,headers:result.headers,body};
      } finally { captured.delete(id); }
    }
  };
}
