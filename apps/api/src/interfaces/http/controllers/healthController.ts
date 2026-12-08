import type { GetHealthStatusUseCase } from '../../../application/useCases/health/GetHealthStatusUseCase.js';
import { sendJson, type HttpContext } from '../context.js';

export function createHealthController(getHealthStatus: GetHealthStatusUseCase) {
  return async (ctx: HttpContext): Promise<void> => {
    const status = await getHealthStatus.execute();
    sendJson(ctx.res, status.status === 'ok' ? 200 : 503, status);
  };
}
