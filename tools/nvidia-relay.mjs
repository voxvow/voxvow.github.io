// Minimal CORS relay for NVIDIA NIM (which sends no CORS headers).
// Dev: binds 127.0.0.1 on a dynamic free port; writes URL to .dev/nvidia-relay.url.
// For public use, self-host behind HTTPS + your own auth. Key forwarded only to NVIDIA; never logged.
import http from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const arg = (name, dflt) => { const i=args.indexOf(name); return i>=0 && args[i+1] ? args[i+1] : dflt; };
const allowOrigin = arg('--allow-origin', '*');
const target = 'https://integrate.api.nvidia.com';
const ALLOW = new Set(['/v1/models','/v1/chat/completions','/v1/completions']);
const server = http.createServer(async (req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
    'Access-Control-Max-Age': '600',
    'Vary': 'Origin',
  };
  if (req.method==='OPTIONS'){ res.writeHead(204,cors); res.end(); return; }
  const path = (req.url||'').split('?')[0];
  if (path==='/healthz'){ res.writeHead(200,{ 'content-type':'application/json', ...cors }); res.end('{"ok":true}'); return; }
  if (!ALLOW.has(path)){ res.writeHead(404,{ 'content-type':'application/json', ...cors }); res.end('{"error":"not_found"}'); return; }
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
  const url = `http://127.0.0.1:${port}/v1`;
  mkdirSync('.dev', { recursive:true });
  writeFileSync('.dev/nvidia-relay.url', url+'\n');
  console.log(`NVIDIA relay: ${url}  (dynamic port, CORS ${allowOrigin}; URL saved to .dev/nvidia-relay.url)`);
  console.log('Panel: provider NVIDIA NIM, Relay/base URL = the URL above. Never expose publicly without HTTPS + auth.');
});
