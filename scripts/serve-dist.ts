import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist', 'audile', 'browser');
const host = '127.0.0.1';
const port = Number(process.env['E2E_PORT'] || 4173);

const mimeTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
};

async function resolveFile(urlPath: string): Promise<{ filePath: string; status: number }> {
  const decoded = decodeURIComponent(urlPath.split('?')[0] || '/');
  const relative = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(distDir, relative);

  if (!candidate.startsWith(distDir)) {
    return { filePath: path.join(distDir, 'index.html'), status: 200 };
  }

  try {
    const info = await stat(candidate);
    if (info.isFile()) {
      return { filePath: candidate, status: 200 };
    }
    if (info.isDirectory()) {
      const indexFile = path.join(candidate, 'index.html');
      const indexInfo = await stat(indexFile);
      if (indexInfo.isFile()) {
        return { filePath: indexFile, status: 200 };
      }
    }
  } catch {
  }

  return { filePath: path.join(distDir, 'index.html'), status: 200 };
}

const server = http.createServer(async (req, res) => {
  const { filePath, status } = await resolveFile(req.url || '/');
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(status, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  console.log(`Static dist server listening on http://${host}:${port}`);
});
