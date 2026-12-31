import type {
  RunScheduledHackerNewsDigestUseCase,
  RunScheduledHackerNewsSyncUseCase
} from '../../application/useCases/hackerNews/HackerNewsUseCases.js';

export const HN_SCHEDULER_CHECK_INTERVAL_MS = 30 * 60_000;
const SYNC_ERROR_RETRY_COOLDOWN_MS = 10 * 60_000;
const DIGEST_ERROR_RETRY_COOLDOWN_MS = 30 * 60_000;

export class HackerNewsScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private syncCooldownUntil = 0;
  private digestCooldownUntil = 0;

  constructor(
    private readonly runScheduledDigest: RunScheduledHackerNewsDigestUseCase,
    private readonly runScheduledSync?: RunScheduledHackerNewsSyncUseCase,
    private readonly onLog: (line: string) => void = (line) => {
      process.stdout.write(`${line}\n`);
    }
  ) {}

  start(): void {
    if (this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, HN_SCHEDULER_CHECK_INTERVAL_MS);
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
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      if (this.runScheduledSync && Date.now() >= this.syncCooldownUntil) {
        try {
          const syncOutcome = await this.runScheduledSync.execute();
          if (syncOutcome !== 'skipped') {
            this.onLog(`Hacker News sync status: ${syncOutcome}`);
          }
        } catch (error) {
          this.syncCooldownUntil = Date.now() + SYNC_ERROR_RETRY_COOLDOWN_MS;
          const message = error instanceof Error ? error.message : String(error);
          this.onLog(`Hacker News sync error: ${message}`);
        }
      }

      if (Date.now() >= this.digestCooldownUntil) {
        try {
          const outcome = await this.runScheduledDigest.execute();
          if (outcome !== 'skipped') {
            this.onLog(`Hacker News daily digest status: ${outcome}`);
          }
        } catch (error) {
          this.digestCooldownUntil = Date.now() + DIGEST_ERROR_RETRY_COOLDOWN_MS;
          const message = error instanceof Error ? error.message : String(error);
          this.onLog(`Hacker News daily digest error: ${message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
