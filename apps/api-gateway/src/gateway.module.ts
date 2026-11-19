import { Module } from '@nestjs/common';
import {
  HealthController,
  HttpModule,
  SERVICE_RUNTIME,
} from '../../../packages/technical/nest-http';
import { GatewayController } from './routing/gateway.controller';
import { GatewayService } from './routing/proxy';

@Module({
  imports: [HttpModule],
  controllers: [HealthController, GatewayController],
  providers: [GatewayService, { provide: SERVICE_RUNTIME, useExisting: GatewayService }],
})
export class GatewayModule {}
