import type { RunScheduledHackerNewsDigestUseCase } from '../../application/useCases/hackerNews/HackerNewsUseCases.js';

const CHECK_INTERVAL_MS = 60_000;
const ERROR_RETRY_COOLDOWN_MS = 30 * 60_000;

export class HackerNewsScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private cooldownUntil = 0;

  constructor(
    private readonly runScheduledDigest: RunScheduledHackerNewsDigestUseCase,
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
    if (this.running || Date.now() < this.cooldownUntil) {
      return;
    }
    this.running = true;
    try {
      const outcome = await this.runScheduledDigest.execute();
      if (outcome !== 'skipped') {
        this.onLog(`Hacker News daily digest status: ${outcome}`);
      }
    } catch (error) {
      this.cooldownUntil = Date.now() + ERROR_RETRY_COOLDOWN_MS;
      const message = error instanceof Error ? error.message : String(error);
      this.onLog(`Hacker News daily digest error: ${message}`);
    } finally {
      this.running = false;
    }
  }
}
