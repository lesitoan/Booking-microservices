import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { AuthService } from './auth.service';

@Injectable()
export class SameOriginGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  canActivate(context: ExecutionContext): boolean {
    this.auth.requireOrigin(context.switchToHttp().getRequest().get('Origin'));
    return true;
  }
}
