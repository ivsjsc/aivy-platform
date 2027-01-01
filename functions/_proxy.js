// Same-origin Pages gateway. Cookies remain HttpOnly and belong to the Aivy domain.
const defaultOrigin = 'https://mwmupddwstmzqnuajqyt.supabase.co/functions/v1/aivy-gateway';
export async function proxy({ request, env }) {
  const incoming = new URL(request.url);
  const configured = (env.AIVY_EDGE_URL || defaultOrigin).replace(/\/$/, '');
  const target = new URL(configured + incoming.pathname + incoming.search);
  if (target.protocol !== 'https:') return Response.json({error:'Invalid API configuration'}, {status:503});
  const headers = new Headers();
  for (const key of ['cookie','authorization','content-type','origin','user-agent','access-control-request-method','access-control-request-headers']) {
    const value = request.headers.get(key); if(value) headers.set(key,value);
  }
  try {
    const response = await fetch(target, {
      method:request.method, headers, body:['GET','HEAD','OPTIONS'].includes(request.method)?undefined:request.body, redirect:'manual'
    });
    const type = response.headers.get('content-type') || '';
    if (!type.includes('application/json') && ![204,304].includes(response.status)) {
      return Response.json({error:'Máy chủ Aivy chưa sẵn sàng'}, {status:503,headers:{'cache-control':'no-store'}});
    }
    const output = new Headers(response.headers);
    const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() :
      typeof response.headers.getAll === 'function' ? response.headers.getAll('Set-Cookie') : [response.headers.get('set-cookie')||''];
    output.delete('set-cookie');
    for (const line of cookies) {
      if (line.trim().startsWith('aivy_session=')) output.append('set-cookie',line.trim());
    }
    // Gateway headers are not needed by browsers on this same-origin endpoint.
    output.delete('content-encoding'); output.delete('content-length'); output.delete('transfer-encoding');
    output.set('cache-control','no-store');
    return new Response(response.body,{status:response.status,headers:output});
  } catch {
    return Response.json({error:'Không thể kết nối đến máy chủ Aivy'}, {status:503,headers:{'cache-control':'no-store'}});
  }
}
