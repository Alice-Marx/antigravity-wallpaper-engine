import type { StateStore } from './state.js';
import type { RotationConfig } from './types.js';

export type RotateCallback = (config: RotationConfig) => void;

export class AutoRotator {
  private timer: NodeJS.Timeout | null = null;
  private readonly store: StateStore;
  private readonly onRotate: RotateCallback;

  constructor(store: StateStore, onRotate: RotateCallback) {
    this.store = store;
    this.onRotate = onRotate;
  }

  start(): void {
    this.reschedule();
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  reschedule(): void {
    this.stop();
    const rot = this.store.get().rotation;
    if (!rot.enabled || rot.paused) {
      if (rot.nextRotateAt !== null) {
        this.store.save((draft) => {
          draft.rotation.nextRotateAt = null;
        });
      }
      return;
    }

    const intervalMs = Math.max(1, Math.min(240, rot.intervalMinutes)) * 60_000;
    const nextTs = Date.now() + intervalMs;
    this.store.save((draft) => {
      draft.rotation.nextRotateAt = new Date(nextTs).toISOString();
    });

    this.timer = setTimeout(() => {
      try {
        const latest = this.store.get().rotation;
        if (latest.enabled && !latest.paused) {
          this.onRotate(latest);
          this.store.save((draft) => {
            draft.rotation.lastRotatedAt = new Date().toISOString();
          });
        }
      } catch (err) {
        console.error('[wallpaper-engine] auto-rotate error:', err);
      } finally {
        this.reschedule();
      }
    }, intervalMs);

    // Do not block Node process exit when MCP stdio closes
    this.timer.unref();
  }
}
