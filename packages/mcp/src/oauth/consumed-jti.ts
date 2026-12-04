/**
 * One-time JTI consumption for OAuth authorization codes (replay protection).
 *
 * @packageDocumentation
 */

/**
 * Records that an authorization-code JTI has been redeemed.
 */
export type ConsumedJtiStore = {
  /**
   * Attempts to mark `jti` as consumed.
   *
   * @param jti - Unique authorization-code id.
   * @param ttlSec - How long to remember the consumption (auth-code TTL).
   * @returns `true` when this is the first successful consume.
   */
  tryConsume: (jti: string, ttlSec: number) => boolean
}

/**
 * Process-local consumed-JTI set (shared across warm Lambda invokes in one env).
 */
const globalConsumed = new Map<string, number>()

/**
 * In-memory {@link ConsumedJtiStore} with TTL eviction.
 */
export class MemoryConsumedJtiStore implements ConsumedJtiStore {
  /**
   * @param store - Optional shared map (defaults to process-global).
   */
  constructor(private readonly store: Map<string, number> = globalConsumed) {}

  /**
   * Attempts to mark `jti` as consumed for this process.
   *
   * @param jti - Unique authorization-code id.
   * @param ttlSec - How long to remember the consumption.
   * @returns `true` when this is the first successful consume.
   */
  tryConsume(jti: string, ttlSec: number): boolean {
    const now = Math.floor(Date.now() / 1000)
    this.evict(now)
    if (this.store.has(jti)) {
      return false
    }
    this.store.set(jti, now + Math.max(1, ttlSec))
    return true
  }

  private evict(nowSec: number): void {
    for (const [key, exp] of this.store) {
      if (exp <= nowSec) {
        this.store.delete(key)
      }
    }
  }
}
