import path from 'node:path';

export function sanitizeResumeFileName(rawFileName: string): string {
  const withoutPaths = rawFileName.trim().replace(/[/\\]/g, '');
  return path.posix.basename(withoutPaths).trim();
}

function splitFileNameParts(cleanFileName: string): { baseStem: string; extension: string } {
  const lastDot = cleanFileName.lastIndexOf('.');
  const hasExtension = lastDot > 0 && lastDot < cleanFileName.length - 1;
  const stem = hasExtension ? cleanFileName.slice(0, lastDot) : cleanFileName;
  const extension = hasExtension ? cleanFileName.slice(lastDot) : '';
  const strippedStem = stem.replace(/^(.+)_v\d+$/i, '$1').trim() || stem;
  return {
    baseStem: strippedStem,
    extension
  };
}

export function extractBaseFileName(rawFileName: string): string {
  const clean = sanitizeResumeFileName(rawFileName);
  const { baseStem, extension } = splitFileNameParts(clean);
  return `${baseStem}${extension}`.toLowerCase();
}

export function formatVersionedFileName(rawFileName: string, version: number): string {
  const clean = sanitizeResumeFileName(rawFileName);
  const { baseStem, extension } = splitFileNameParts(clean);
  return `${baseStem}_v${version}${extension}`;
}
