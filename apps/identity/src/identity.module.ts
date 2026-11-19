import { IdentityRuntime } from './bootstrap/identity-runtime.service';
import { Module } from '@nestjs/common';
import { DATABASE } from '../../../packages/technical/database';
import { IdentityDatabase } from './data/identity-database';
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
  imports: [HttpModule],
  controllers: [AuthController, ServiceTokensController, HealthController],
  providers: [
    IdentityDatabase,
    { provide: DATABASE, useExisting: IdentityDatabase },
    Users,
    AuthService,
    SameOriginGuard,
    ServiceCredentialsGuard,
    IdentityRuntime,
    { provide: SERVICE_RUNTIME, useExisting: IdentityRuntime },
  ],
})
export class IdentityModule {}
