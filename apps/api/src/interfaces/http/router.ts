import type { HttpContext } from './context.js';
import { sendJson } from './context.js';
import { mapErrorToHttp } from './errorMapper.js';

export type RouteHandler = (ctx: HttpContext) => Promise<void>;

interface CompiledRoute {
  method: string;
  segments: string[];
  handler: RouteHandler;
}

export class HttpRouter {
  private readonly routes: CompiledRoute[] = [];

  register(method: string, pattern: string, handler: RouteHandler): void {
    const segments = pattern.split('/').filter(Boolean);
    this.routes.push({ method: method.toUpperCase(), segments, handler });
  }

  async dispatch(ctx: HttpContext): Promise<boolean> {
    const requestSegments = ctx.url.pathname.split('/').filter(Boolean);
    const method = (ctx.req.method ?? 'GET').toUpperCase();

    for (const route of this.routes) {
      if (route.method !== method || route.segments.length !== requestSegments.length) {
        continue;
      }

      const params: Record<string, string> = {};
      let matched = true;

      for (let i = 0; i < route.segments.length; i += 1) {
        const patternSeg = route.segments[i];
        const reqSeg = requestSegments[i];
        if (!patternSeg || reqSeg === undefined) {
          matched = false;
          break;
        }
        if (patternSeg.startsWith(':')) {
          params[patternSeg.slice(1)] = decodeURIComponent(reqSeg);
        } else if (patternSeg !== reqSeg) {
          matched = false;
          break;
        }
      }

      if (!matched) {
        continue;
      }

      ctx.params = params;
      try {
        await route.handler(ctx);
      } catch (error) {
        const mapped = mapErrorToHttp(error);
        sendJson(ctx.res, mapped.statusCode, mapped.body);
      }
      return true;
    }

    return false;
  }
}
