import { describe, expect, it, vi } from 'vitest';
import { createPinGuard, FIRST_LOCK_MS, MAX_LOCK_MS, MAX_PIN_ATTEMPTS, randomPin } from '../../electron/pinGuard';

function sequence(...pins: string[]) {
  let i = 0;
  return () => pins[i++];
}

describe('pin guard', () => {
  it('accepts the PIN once, then rotates it', () => {
    const onChange = vi.fn();
    const guard = createPinGuard(onChange, sequence('111111', '222222'));
    expect(guard.check('111111')).toBe('accepted');
    expect(guard.pin).toBe('222222');
    expect(onChange).toHaveBeenCalledWith('222222');
    expect(guard.check('111111')).toBe('rejected');
  });

  it('rotates the PIN after too many wrong guesses', () => {
    let t = 0;
    const guard = createPinGuard(() => {}, sequence('111111', '222222'), () => t);
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) expect(guard.check('000000')).toBe('rejected');
    expect(guard.check('000000')).toBe('reset');
    expect(guard.pin).toBe('222222');
    t += FIRST_LOCK_MS;
    expect(guard.check('111111')).toBe('rejected');
  });

  it('locks pairing after each run of wrong guesses, even for the right PIN', () => {
    let t = 0;
    const guard = createPinGuard(() => {}, sequence('111111', '222222', '333333'), () => t);
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) guard.check('000000');
    expect(guard.check('222222')).toBe('locked');
    t += FIRST_LOCK_MS - 1;
    expect(guard.check('222222')).toBe('locked');
    t += 1;
    expect(guard.check('222222')).toBe('accepted');
  });

  it('doubles the lock on every lockout, up to the cap', () => {
    let t = 0;
    const pins = Array.from({ length: 40 }, (_, i) => String(100000 + i));
    const guard = createPinGuard(() => {}, sequence(...pins), () => t);
    const locks: number[] = [];
    for (let round = 0; round < 8; round++) {
      for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) guard.check('000000');
      locks.push(guard.lockedForMs);
      t += guard.lockedForMs;
    }
    expect(locks.slice(0, 4)).toEqual([FIRST_LOCK_MS, FIRST_LOCK_MS * 2, FIRST_LOCK_MS * 4, FIRST_LOCK_MS * 8]);
    expect(Math.max(...locks)).toBe(MAX_LOCK_MS);
  });

  it('Reset pairing on the PC lifts the lock', () => {
    let t = 0;
    const guard = createPinGuard(() => {}, sequence('111111', '222222', '333333'), () => t);
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) guard.check('000000');
    guard.rotate();
    expect(guard.lockedForMs).toBe(0);
    expect(guard.check('333333')).toBe('accepted');
  });

  it('generates six-digit PINs', () => {
    for (let i = 0; i < 50; i++) expect(randomPin()).toMatch(/^\d{6}$/);
  });
});
