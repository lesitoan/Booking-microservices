import { Module } from '@nestjs/common';
import { HttpModule, HealthController, SERVICE_RUNTIME } from './platform/nest-http';
import { DatabaseModule } from './modules/database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { ServiceAuthModule } from './modules/service-auth/service-auth.module';
import { IdentityRuntime } from './modules/health/runtime.service';
@Module({
  imports: [HttpModule, DatabaseModule, AuthModule, ServiceAuthModule],
  controllers: [HealthController],
  providers: [IdentityRuntime, { provide: SERVICE_RUNTIME, useExisting: IdentityRuntime }],
})
export class IdentityModule {}
