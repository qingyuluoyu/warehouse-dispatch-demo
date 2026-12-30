export function demoAssets(files) {
  return (url, request) => {
    if (!['GET', 'HEAD'].includes(request.method)) return null
    const key = url.pathname === '/' ? '/index.html' : url.pathname
    const file = Object.hasOwn(files, key) && files[key]
    if (!file) return null
    return new Response(
      request.method === 'HEAD' ? null : Uint8Array.from(atob(file.base64), char => char.charCodeAt(0)),
      { headers: {
        'Content-Type': file.type,
        'Cache-Control': key === '/index.html' ? 'no-store' : 'public,max-age=3600',
        'Referrer-Policy': 'no-referrer'
      } }
    )
  }
}
