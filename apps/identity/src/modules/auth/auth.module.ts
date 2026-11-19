import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersRepository } from './users.repository';
import { SameOriginGuard } from './same-origin.guard';
@Module({
  controllers: [AuthController],
  providers: [AuthService, UsersRepository, SameOriginGuard],
  exports: [AuthService],
})
export class AuthModule {}
