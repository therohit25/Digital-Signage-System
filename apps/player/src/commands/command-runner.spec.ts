import type { DeviceCommandType } from '@signage/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandRunner } from './command-runner';

function setup() {
  const log: string[] = [];
  const canRestart = vi.fn(async () => true);
  const completeCommand = vi.fn(async (id: string, { ok }: { ok: boolean }) => {
    log.push(`${id} ${ok ? 'ok' : 'failed'}`);
  });
  const runner = new CommandRunner({
    canRestart,
    restart: () => log.push('restart'),
    sync: () => log.push('sync'),
    clearFiles: () => log.push('clear'),
  });
  const run = (...types: DeviceCommandType[]) =>
    runner.run(
      { completeCommand },
      types.map((type, index) => ({ id: `${index + 1}`, type })),
    );
  return { log, canRestart, completeCommand, run };
}

describe('CommandRunner', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('carries out commands in order and reports each', async () => {
    const { log, run } = setup();
    await run('clear_files', 'sync');
    expect(log).toEqual(['clear', '1 ok', 'sync', '2 ok']);
  });

  it('reports a restart before restarting', async () => {
    const { log, run } = setup();
    await run('restart', 'sync');
    expect(log).toEqual(['1 ok', 'restart']);
  });

  it('does not restart when the report fails, and tries again later', async () => {
    const { log, completeCommand, run } = setup();
    completeCommand.mockRejectedValueOnce(new Error('offline'));
    await run('restart');
    expect(log).toEqual([]);
    await run('restart');
    expect(log).toEqual(['1 ok', 'restart']);
  });

  it('refuses to restart when the player would not load again', async () => {
    const { log, canRestart, run } = setup();
    canRestart.mockResolvedValueOnce(false);
    await run('restart');
    expect(log).toEqual(['1 failed']);
  });

  it('only repeats the report when that got lost', async () => {
    const { log, completeCommand, run } = setup();
    completeCommand.mockRejectedValueOnce(new Error('offline'));
    await run('clear_files');
    await run('clear_files');
    expect(log).toEqual(['clear', '1 ok']);
  });

  it('leaves commands alone that it does not know', async () => {
    const { log, run } = setup();
    await run('dance' as DeviceCommandType, 'sync');
    expect(log).toEqual(['sync', '2 ok']);
  });
});
