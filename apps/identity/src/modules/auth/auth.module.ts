import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersRepository } from './users.repository';
import { SameOriginGuard } from './same-origin.guard';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
@Module({
  controllers: [AuthController, AdminUsersController],
  providers: [AuthService, UsersRepository, SameOriginGuard, AdminUsersService],
  exports: [AuthService],
})
export class AuthModule {}
