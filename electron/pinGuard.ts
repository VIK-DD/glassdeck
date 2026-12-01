// One-time pairing PIN. It rotates after every successful pairing and after too many wrong guesses.
// Rotating alone does not stop a brute force (every guess still has the same 1-in-a-million chance),
// so each run of wrong guesses also locks pairing for a while, and the lock doubles each time.
// At most MAX_PIN_ATTEMPTS guesses per lock window makes walking the PIN space take months.
import { randomInt, timingSafeEqual } from 'node:crypto';

export const PIN_LENGTH = 6;
export const MAX_PIN_ATTEMPTS = 5;
export const FIRST_LOCK_MS = 30_000;
export const MAX_LOCK_MS = 15 * 60_000;

export type PinCheck = 'accepted' | 'rejected' | 'reset' | 'locked';

export function randomPin(): string {
  return String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
}

export function createPinGuard(
  onChange: (pin: string) => void,
  generate: () => string = randomPin,
  now: () => number = Date.now,
) {
  let pin = generate();
  let failures = 0;
  let lockouts = 0;
  let lockedUntil = 0;

  function rotate() {
    pin = generate();
    failures = 0;
    onChange(pin);
  }

  return {
    get pin() {
      return pin;
    },
    /** Milliseconds until pairing is allowed again (0 when it is open). */
    get lockedForMs() {
      return Math.max(0, lockedUntil - now());
    },
    check(candidate: string): PinCheck {
      if (now() < lockedUntil) return 'locked';
      if (safeEqual(candidate, pin)) {
        lockouts = 0;
        rotate();
        return 'accepted';
      }
      failures += 1;
      if (failures >= MAX_PIN_ATTEMPTS) {
        lockedUntil = now() + Math.min(MAX_LOCK_MS, FIRST_LOCK_MS * 2 ** lockouts);
        lockouts += 1;
        rotate();
        return 'reset';
      }
      return 'rejected';
    },
    /** New PIN from the PC itself ("Reset pairing"): someone is at the keyboard, so the lock lifts. */
    rotate() {
      lockedUntil = 0;
      lockouts = 0;
      rotate();
    },
  };
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
