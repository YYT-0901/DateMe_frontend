interface Env {
  BACKEND_ORIGIN: string
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BACKEND_ORIGIN) {
    return new Response(
      JSON.stringify({ error: { code: 'backend_not_configured' } }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
    )
  }

  const incoming = new URL(request.url)
  const origin = env.BACKEND_ORIGIN.replace(/\/+$/, '')
  const target = `${origin}${incoming.pathname}${incoming.search}`

  const headers = new Headers(request.headers)
  headers.delete('host')
  headers.delete('content-length')

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual', // 关键：透传 OIDC 302/303 重定向与 Set-Cookie 给浏览器
  })

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: upstream.headers,
  })
}