const http = require('http'), fs = require('fs'), path = require('path');
const R = 'D:\\github\\test2';
const M = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.mjs':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.mp3':'audio/mpeg', '.json':'application/json' };
http.createServer((req, res) => {
  let u = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
  if (!u || u.endsWith('/')) u += 'index.html';
  const fp = path.join(R, u);
  if (!fp.startsWith(R) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': M[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
}).listen(8765, '127.0.0.1', () => console.log('READY 8765'));