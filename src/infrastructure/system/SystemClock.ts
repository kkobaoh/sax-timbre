import type { Clock } from '../../application/ports/Clock.ts';
import type { Timer } from '../../application/ports/Timer.ts';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class SystemTimer implements Timer {
  delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
