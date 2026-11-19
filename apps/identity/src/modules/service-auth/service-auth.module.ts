import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ServiceTokensController } from './service-tokens.controller';
import { ServiceCredentialsGuard } from './service-credentials.guard';
@Module({
  imports: [AuthModule],
  controllers: [ServiceTokensController],
  providers: [ServiceCredentialsGuard],
})
export class ServiceAuthModule {}
