import type { Connection } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthService } from './health.service.js';

const serviceWith = (readyState: number, command: () => Promise<unknown>) =>
  new HealthService({ readyState, db: { command } } as unknown as Connection);

describe('HealthService.ready', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is ok when the database answers', async () => {
    const report = await serviceWith(1, async () => ({ ok: 1 })).ready();
    expect(report).toMatchObject({ status: 'ok', checks: { database: 'up' } });
  });

  it('is down without pinging when disconnected', async () => {
    const command = vi.fn();
    const report = await serviceWith(0, command).ready();
    expect(report.checks.database).toBe('down');
    expect(command).not.toHaveBeenCalled();
  });

  it('is down after two seconds when the ping hangs', async () => {
    const pending = serviceWith(1, () => new Promise(() => {})).ready();
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(pending).resolves.toMatchObject({ checks: { database: 'down' } });
  });
});
