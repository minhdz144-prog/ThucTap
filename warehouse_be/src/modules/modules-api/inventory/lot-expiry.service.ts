import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../../modules-system/prisma/prisma.service';
import {
  BUSINESS_TIME,
  STATUS,
  SYSTEM_ACTOR_USERNAME,
} from '../../../common/constant';
import { addCalendarDays, businessToday } from '../operations/expiry-date';
import { minimumShelfLifeDays } from '../operations/lot-policy';
import { nearExpiryDays } from './lot-disposal.service';

const BATCH_SIZE = 250;
const MAX_BATCHES = 100;

@Injectable()
export class LotExpiryService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(LotExpiryService.name);
  private hourly?: ReturnType<typeof setInterval>;
  private daily?: ReturnType<typeof setTimeout>;
  private running = false;
  private stopped = false;

  constructor(private readonly prisma: PrismaService) {
    minimumShelfLifeDays();
    nearExpiryDays();
    if (
      process.env.LOT_EXPIRY_AUTO_ENABLED !== undefined &&
      !['true', 'false'].includes(process.env.LOT_EXPIRY_AUTO_ENABLED)
    )
      throw new Error('LOT_EXPIRY_AUTO_ENABLED must be true or false');
  }

  async onApplicationBootstrap() {
    if (process.env.LOT_EXPIRY_AUTO_ENABLED === 'false') return;
    await this.runSafely();
    this.hourly = setInterval(() => void this.runSafely(), 60 * 60_000);
    this.hourly.unref();
    this.scheduleDaily();
  }

  private scheduleDaily() {
    if (this.stopped) return;
    const now = new Date();
    let day = businessToday(now);
    let next = new Date(
      `${day.toISOString().slice(0, 10)}T00:05:00${BUSINESS_TIME.UTC_OFFSET}`,
    );
    if (next <= now) {
      day = addCalendarDays(day, 1);
      next = new Date(
        `${day.toISOString().slice(0, 10)}T00:05:00${BUSINESS_TIME.UTC_OFFSET}`,
      );
    }
    this.daily = setTimeout(() => {
      void this.runSafely().finally(() => this.scheduleDaily());
    }, next.getTime() - now.getTime());
    this.daily.unref();
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.hourly) clearInterval(this.hourly);
    if (this.daily) clearTimeout(this.daily);
  }

  private async runSafely() {
    try {
      await this.expire();
    } catch (error) {
      this.logger.error(
        'Failed to mark expired lots; circulation guards remain active',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  async expire(now = new Date()) {
    if (this.running) return { updated: 0, skipped: true };
    this.running = true;
    try {
      const actor = await this.prisma.users.findFirst({
        where: {
          username: { equals: SYSTEM_ACTOR_USERNAME, mode: 'insensitive' },
          status: STATUS.INACTIVE,
          password_hash: null,
          is_deleted: false,
        },
        select: { id: true },
      });
      if (!actor)
        throw new Error('SYSTEM audit actor is required for lot expiry');
      const today = businessToday(now);
      let updated = 0;
      for (let batch = 0; batch < MAX_BATCHES; batch++) {
        const count = await this.prisma.withActor(actor.id, async (tx) => {
          const [lock] = await tx.$queryRaw<
            Array<{ acquired: boolean }>
          >`SELECT pg_try_advisory_xact_lock(hashtextextended('wms-lot-expiry', 0)) AS acquired`;
          if (!lock?.acquired) return 0;
          // Do not decrement physical stock or release customer reservations here.
          return tx.$executeRaw`UPDATE lots SET status = ${STATUS.EXPIRED}, updated_by = ${actor.id}
            WHERE id IN (SELECT id FROM lots WHERE status = ${STATUS.ACTIVE}
              AND expiry_date < ${today.toISOString().slice(0, 10)}::date ORDER BY id LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED)`;
        });
        updated += count;
        if (count < BATCH_SIZE) break;
      }
      if (updated)
        this.logger.log(
          `Marked ${updated} lots EXPIRED for ${today.toISOString().slice(0, 10)}`,
        );
      return {
        updated,
        skipped: false,
        businessDate: today.toISOString().slice(0, 10),
      };
    } finally {
      this.running = false;
    }
  }
}
