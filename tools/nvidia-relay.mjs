// Minimal CORS relay for NVIDIA NIM (which sends no CORS headers).
// Dev: binds 127.0.0.1 on a dynamic free port. Self-host for production behind HTTPS + your own auth.
// The key is forwarded only to integrate.api.nvidia.com and never logged.
import http from 'node:http';
const args = process.argv.slice(2);
const arg = (name, dflt) => { const i=args.indexOf(name); return i>=0 && args[i+1] ? args[i+1] : dflt; };
const allowOrigin = arg('--allow-origin', '*');
const target = 'https://integrate.api.nvidia.com';
const server = http.createServer(async (req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Max-Age': '600',
  };
  if (req.method==='OPTIONS'){ res.writeHead(204,cors); res.end(); return; }
  if (req.url==='/healthz'){ res.writeHead(200,{ 'content-type':'application/json', ...cors }); res.end('{"ok":true}'); return; }
  if (!req.url.startsWith('/v1/')){ res.writeHead(404,cors); res.end(); return; }
  const chunks=[]; for await (const c of req) chunks.push(c);
  const headers={};
  if (req.headers.authorization) headers.authorization=req.headers.authorization;
  if (req.headers['content-type']) headers['content-type']=req.headers['content-type'];
  try {
    const up = await fetch(target+req.url, { method:req.method, headers,
      body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks) });
    res.writeHead(up.status, { 'content-type':up.headers.get('content-type')||'application/json', ...cors });
    res.end(Buffer.from(await up.arrayBuffer()));
  } catch {
    res.writeHead(502, { 'content-type':'application/json', ...cors });
    res.end(JSON.stringify({ error:'relay_upstream_failed' }));
  }
});
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  console.log(`NVIDIA relay: http://127.0.0.1:${port}/v1  (dynamic port, CORS ${allowOrigin})`);
  console.log('In the panel: provider NVIDIA NIM, Relay base URL = the URL above. Never expose publicly without HTTPS + auth.');
});
