import { Module } from '@nestjs/common';
import { HttpModule, HealthController, SERVICE_RUNTIME } from './platform/nest-http';
import { RoutingModule } from './modules/routing/routing.module';
import { GatewayService } from './modules/routing/proxy.service';
@Module({
  imports: [HttpModule, RoutingModule],
  controllers: [HealthController],
  providers: [{ provide: SERVICE_RUNTIME, useExisting: GatewayService }],
})
export class GatewayModule {}
