import {
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { Public } from '../../../common/decorators/public.decorator';
import { LotExpiryService } from './lot-expiry.service';
import { responseSuccess } from '../../../common/helpers/response.helper';

/** External schedulers can trigger the same worker when the app is serverless. */
@Controller('internal/lot-expiry')
@ApiTags('Internal jobs')
export class LotExpiryJobController {
  constructor(private readonly service: LotExpiryService) {}

  @Post('run')
  @Public()
  @ApiHeader({
    name: 'Authorization',
    description: 'Bearer LOT_EXPIRY_JOB_SECRET (separate from user JWT)',
  })
  @ApiOperation({
    summary: 'Run expiry worker; requires an independent scheduler secret',
  })
  async run(@Headers('authorization') authorization?: string) {
    const secret = process.env.LOT_EXPIRY_JOB_SECRET;
    const expected = Buffer.from(`Bearer ${secret ?? ''}`);
    const actual = Buffer.from(authorization ?? '');
    if (
      !secret ||
      secret.length < 32 ||
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    )
      throw new UnauthorizedException('Invalid scheduler credentials');
    return responseSuccess(
      await this.service.expire(),
      'Expiry worker completed',
    );
  }
}
