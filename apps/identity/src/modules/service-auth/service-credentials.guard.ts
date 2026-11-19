import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class ServiceCredentialsGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  canActivate(context: ExecutionContext): boolean {
    this.auth.requireServiceCredentials(context.switchToHttp().getRequest().get('Authorization'));
    return true;
  }
}
