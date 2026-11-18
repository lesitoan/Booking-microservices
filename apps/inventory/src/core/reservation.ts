export const holdSeconds = 600;

export function expired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}
