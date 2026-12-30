import { getLocalDateTimeParts } from '../../application/useCases/hackerNews/HackerNewsUseCases.js';
import type { AutoRejectStaleApplicationsUseCase } from '../../application/useCases/jobs/JobApplicationUseCases.js';

const CHECK_INTERVAL_MS = 15 * 60_000;
const ERROR_RETRY_COOLDOWN_MS = 10 * 60_000;
const DEFAULT_TIME_ZONE = 'Asia/Kolkata';
const DEFAULT_WINDOW_START_HOUR = 2;
const DEFAULT_WINDOW_END_HOUR = 4;

export interface StaleApplicationSchedulerOptions {
  timeZone?: string | undefined;
  windowStartHour?: number | undefined;
  windowEndHour?: number | undefined;
  nowFn?: (() => Date) | undefined;
  onLog?: ((line: string) => void) | undefined;
}

export class StaleApplicationScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private cooldownUntil = 0;
  private lastRunDateKey: string | null = null;
  private readonly timeZone: string;
  private readonly windowStartHour: number;
  private readonly windowEndHour: number;
  private readonly nowFn: () => Date;
  private readonly onLog: (line: string) => void;

  constructor(
    private readonly autoRejectStale: AutoRejectStaleApplicationsUseCase,
    options: StaleApplicationSchedulerOptions = {}
  ) {
    this.timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
    this.windowStartHour = options.windowStartHour ?? DEFAULT_WINDOW_START_HOUR;
    this.windowEndHour = options.windowEndHour ?? DEFAULT_WINDOW_END_HOUR;
    this.nowFn = options.nowFn ?? (() => new Date());
    this.onLog =
      options.onLog ??
      ((line) => {
        process.stdout.write(`${line}\n`);
      });
  }

  start(): void {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, CHECK_INTERVAL_MS);
    this.timer.unref();
    void this.tick();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<void> {
    const now = this.nowFn();
    if (this.running || now.getTime() < this.cooldownUntil) {
      return;
    }
    const localParts = getLocalDateTimeParts(now, this.timeZone);
    if (
      localParts.hour < this.windowStartHour ||
      localParts.hour >= this.windowEndHour ||
      this.lastRunDateKey === localParts.dateKey
    ) {
      return;
    }
    this.running = true;
    try {
      const result = await this.autoRejectStale.execute();
      this.lastRunDateKey = localParts.dateKey;
      if (result.updatedCount > 0) {
        this.onLog(`Auto-rejected ${result.updatedCount} stale job application(s).`);
      }
    } catch (error) {
      this.cooldownUntil = now.getTime() + ERROR_RETRY_COOLDOWN_MS;
      const message = error instanceof Error ? error.message : String(error);
      this.onLog(`Stale application auto-rejection error: ${message}`);
    } finally {
      this.running = false;
    }
  }
}
