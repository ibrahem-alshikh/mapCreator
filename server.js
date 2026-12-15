// mapCreator — tiny zero-dependency static server.  Run:  node server.js  [port]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const root = __dirname;
const port = +process.argv[2] || 5173;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.geojson': 'application/geo+json', '.md': 'text/markdown; charset=utf-8',
};

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(root, path.normalize(p).replace(/^([/\\])+/, ''));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => {
  const url = 'http://localhost:' + port;
  console.log('\n  mapCreator is running →  ' + url + '\n  (Ctrl+C to stop)\n');
  if (!process.argv.includes('--no-open')) {
    const cmd = process.platform === 'win32' ? 'start "" ' + url : process.platform === 'darwin' ? 'open ' + url : 'xdg-open ' + url;
    exec(cmd);
  }
});
