import { IdentityRuntime } from './bootstrap/identity-runtime.service';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../packages/technical/database.module';
import {
  HealthController,
  HttpModule,
  SERVICE_RUNTIME,
} from '../../../packages/technical/nest-http';
import { AuthService } from './application/auth.service';
import { Users } from './data/users';
import { AuthController, ServiceTokensController } from './entrypoints/auth.controller';
import { SameOriginGuard, ServiceCredentialsGuard } from './entrypoints/auth.guards';

@Module({
  imports: [HttpModule, DatabaseModule.forService('identity')],
  controllers: [AuthController, ServiceTokensController, HealthController],
  providers: [
    Users,
    AuthService,
    SameOriginGuard,
    ServiceCredentialsGuard,
    IdentityRuntime,
    { provide: SERVICE_RUNTIME, useExisting: IdentityRuntime },
  ],
})
export class IdentityModule {}
