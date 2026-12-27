import fs from 'node:fs';
import fsp from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive'
};

export function resolveWebDistDirectory(explicitDir?: string | null): string | null {
  if (explicitDir === null) {
    return null;
  }
  if (explicitDir) {
    return path.resolve(explicitDir);
  }

  const candidates = [
    path.resolve(process.cwd(), 'apps/web/dist'),
    path.resolve(process.cwd(), '../web/dist'),
    path.resolve(import.meta.dirname, '../../../../web/dist')
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return null;
}

function isWithinRoot(rootPath: string, candidatePath: string): boolean {
  return candidatePath === rootPath || candidatePath.startsWith(`${rootPath}${path.sep}`);
}

async function tryStatFile(filePath: string): Promise<fs.Stats | null> {
  try {
    const stat = await fsp.stat(filePath);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

export function createStaticFileHandler(webDistDir: string | null) {
  const resolvedRoot = webDistDir ? path.resolve(webDistDir) : null;

  return async (
    req: IncomingMessage,
    res: ServerResponse,
    url: URL
  ): Promise<boolean> => {
    if (!resolvedRoot) {
      return false;
    }

    const method = (req.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return false;
    }

    if (url.pathname.startsWith('/api/') || url.pathname === '/api') {
      return false;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      return false;
    }

    if (decodedPath.includes('\0')) {
      return false;
    }

    const relativeRequest = decodedPath.replace(/^\/+/, '');
    const candidatePath =
      relativeRequest.length === 0
        ? path.join(resolvedRoot, 'index.html')
        : path.resolve(resolvedRoot, relativeRequest);

    if (!isWithinRoot(resolvedRoot, candidatePath)) {
      return false;
    }

    let targetFile = candidatePath;
    let fileStat = await tryStatFile(targetFile);
    let isSpaFallback = false;

    if (!fileStat) {
      if (path.extname(relativeRequest).length > 0) {
        return false;
      }
      targetFile = path.join(resolvedRoot, 'index.html');
      fileStat = await tryStatFile(targetFile);
      isSpaFallback = true;
    }

    if (!fileStat) {
      return false;
    }

    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const isImmutableAsset =
      !isSpaFallback && url.pathname.startsWith('/assets/') && ext !== '.html';

    const headers: Record<string, string | number> = {
      'Content-Type': contentType,
      'Content-Length': fileStat.size,
      'Cache-Control': isImmutableAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    if (ext === '.apk') {
      headers['Content-Disposition'] = `attachment; filename="${path.basename(targetFile)}"`;
    }

    res.writeHead(200, headers);

    if (method === 'HEAD') {
      res.end();
      return true;
    }

    await new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(targetFile);
      stream.on('error', reject);
      res.on('finish', resolve);
      stream.pipe(res);
    });

    return true;
  };
}
