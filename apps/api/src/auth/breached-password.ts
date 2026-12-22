import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';

/**
 * Checks a new password against Have I Been Pwned. Only the first 5 characters of its
 * SHA-1 hash leave the server. If the service is down the join is not blocked: it is logged.
 */
@Injectable()
export class BreachedPasswordService {
  private readonly logger = new Logger('BreachedPassword');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async isBreached(password: string): Promise<boolean> {
    if (!this.config.PWNED_CHECK) return false;
    const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
    try {
      const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
        headers: { 'Add-Padding': 'true' },
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.text()).split('\n').some((line) => {
        const [suffix, count] = line.trim().split(':');
        return suffix === hash.slice(5) && Number(count) > 0;
      });
    } catch (error) {
      this.logger.warn(`Breached-password check skipped: ${String(error)}`);
      return false;
    }
  }
}
