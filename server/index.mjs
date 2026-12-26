import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createCaptchaHandler } from './captcha.mjs';

const apiOnly = process.argv.includes('--api-only');
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? (apiOnly ? 4300 : 4200));
const browserRoot = resolve(import.meta.dirname, '../dist/angul-it/browser');
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const captcha = createCaptchaHandler({ secure: !apiOnly && process.env.CAPTCHA_SECURE_COOKIE !== '0' });

createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path === '/api/captcha/session') return await captcha(request, response);
    if (apiOnly || path.startsWith('/api/') || !['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(404).end();
      return;
    }

    const file = extname(path) ? resolve(browserRoot, '.' + path) : resolve(browserRoot, 'index.html');
    if (!file.startsWith(browserRoot + sep)) {
      response.writeHead(404).end();
      return;
    }

    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    const status = error instanceof URIError ? 400 : error.code === 'ENOENT' ? 404 : 500;
    response.writeHead(status).end();
  }
}).listen(port, host, () => console.log(`Angul-It ${apiOnly ? 'API' : 'server'} listening on http://${host}:${port}`));
