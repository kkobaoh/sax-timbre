import { describe, expect, it } from 'vitest';
import { micProblem } from './micProblem.ts';

describe('マイクが使えない理由の文', () => {
  it.each(['no-device', 'in-use', 'in-app-browser', 'unsupported', 'unknown'] as const)('%s：理由と次の操作がある', (reason) => {
    const p = micProblem(reason);
    expect(p.cause).toMatch(/。$/);
    expect(p.action).toMatch(/ください。$/);
  });
  it('アプリ内ブラウザでは Chrome で開くよう案内する', () => {
    expect(micProblem('in-app-browser').action).toContain('Chromeで開');
    expect(micProblem('unsupported').action).toContain('Chromeで開');
  });
});
