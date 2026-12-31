import type { ApiClient } from '@signage/api-client';
import type { DeviceCommand } from '@signage/shared-types';

export interface CommandActions {
  /** False when the player could not load again, which would leave the TV on an error page. */
  canRestart: () => Promise<boolean>;
  restart: () => void;
  sync: () => void;
  clearFiles: () => void;
}

/** Carries out commands from the dashboard, each once, and reports the results. */
export class CommandRunner {
  private busy = false;
  /** Done, but perhaps not reported: the server repeats a command until it has a result. */
  private readonly done = new Set<string>();

  constructor(private readonly actions: CommandActions) {}

  async run(api: Pick<ApiClient['device'], 'completeCommand'>, commands: DeviceCommand[]): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      for (const { id, type } of commands) {
        if (type === 'restart') {
          const ok = await this.actions.canRestart();
          // Reported first. Otherwise a failed report would restart the TV again and again.
          await api.completeCommand(id, { ok });
          if (ok) return this.actions.restart();
        } else {
          if (!this.done.has(id)) {
            if (type === 'sync') this.actions.sync();
            else if (type === 'clear_files') this.actions.clearFiles();
            // Sent by a newer server. The next version of the player may know it.
            else continue;
            this.done.add(id);
          }
          await api.completeCommand(id, { ok: true });
        }
      }
    } catch (error) {
      console.error('Could not report a command:', error);
    } finally {
      this.busy = false;
    }
  }
}
