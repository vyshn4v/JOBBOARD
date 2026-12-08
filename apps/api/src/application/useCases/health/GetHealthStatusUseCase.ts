import type { HealthStatusDto } from '@jobboard/shared';
import type { DatabaseHealthPort } from '../../../domain/services/DatabaseHealthPort.js';

export interface ProcessMetricsSnapshot {
  rssMb: number;
  heapUsedMb: number;
  uptimeSeconds: number;
}

export class GetHealthStatusUseCase {
  constructor(
    private readonly databaseHealth: DatabaseHealthPort,
    private readonly readMetrics: () => ProcessMetricsSnapshot
  ) {}

  async execute(): Promise<HealthStatusDto> {
    const database = await this.databaseHealth.checkConnectivity();
    const metrics = this.readMetrics();
    return {
      status: database === 'error' ? 'degraded' : 'ok',
      service: 'jobboard-api',
      database,
      rssMb: metrics.rssMb,
      heapUsedMb: metrics.heapUsedMb,
      uptimeSeconds: metrics.uptimeSeconds
    };
  }
}
