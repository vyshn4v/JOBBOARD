import type { HealthStatusDto } from '@jobboard/shared';
import type { CachePort } from '../../../domain/services/CachePort.js';
import type { DatabaseHealthPort } from '../../../domain/services/DatabaseHealthPort.js';

export interface ProcessMetricsSnapshot {
  rssMb: number;
  heapUsedMb: number;
  uptimeSeconds: number;
}

export class GetHealthStatusUseCase {
  constructor(
    private readonly databaseHealth: DatabaseHealthPort,
    private readonly readMetrics: () => ProcessMetricsSnapshot,
    private readonly cache?: CachePort
  ) {}

  async execute(): Promise<HealthStatusDto> {
    const [database, redis] = await Promise.all([
      this.databaseHealth.checkConnectivity(),
      this.cache ? this.cache.checkConnectivity() : Promise.resolve(undefined)
    ]);
    const metrics = this.readMetrics();
    const dto: HealthStatusDto = {
      status: database === 'error' ? 'degraded' : 'ok',
      service: 'jobboard-api',
      database,
      rssMb: metrics.rssMb,
      heapUsedMb: metrics.heapUsedMb,
      uptimeSeconds: metrics.uptimeSeconds
    };
    if (redis !== undefined) {
      dto.redis = redis;
    }
    return dto;
  }
}
