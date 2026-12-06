import { Controller, Get } from '@nestjs/common';
import { Public } from '../../../common/decorators/public.decorator';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('ready')
  @Public()
  ready() {
    return this.healthService.ready();
  }

  @Get()
  @Public()
  check() {
    return { status: 'ok' };
  }
}
