export function parseBooleanFlag(value: unknown): boolean {
  return value === true || String(value || '').trim().toLowerCase() === 'true' || String(value || '').trim() === '1';
}

/**
 * Apple sign-in stays hidden until LoopReel has a dedicated Firebase project.
 * Default false. Enable only with VITE_ENABLE_APPLE_SIGNIN=true at build time
 * (ENABLE_APPLE_SIGNIN is documented in .env.example for deployment parity).
 */
export const ENABLE_APPLE_SIGNIN = parseBooleanFlag(
  (import.meta as any)?.env?.VITE_ENABLE_APPLE_SIGNIN ??
    (import.meta as any)?.env?.ENABLE_APPLE_SIGNIN ??
    false
);
