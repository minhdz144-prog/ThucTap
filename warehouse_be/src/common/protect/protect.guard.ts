import { AUTH_STRATEGY, IS_PUBLIC_KEY } from '../constant';
import { WarehouseAuthorizer } from './warehouse-authorizer';

import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

import { isObservable, lastValueFrom } from 'rxjs';
import { PrismaService } from '../../modules/modules-system/prisma/prisma.service';

@Injectable()
export class ProtectGuard extends AuthGuard(AUTH_STRATEGY.PROTECT) {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {
    super();
  }
  canActivate(context: ExecutionContext) {
    // Add your custom authentication logic here
    // for example, call super.logIn(request) to establish a session.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const result = super.canActivate(context);
    const check = async (allowed: boolean) => {
      if (!allowed) return false;
      return new WarehouseAuthorizer(this.reflector, this.prisma).authorize(
        context,
      );
    };
    return result instanceof Promise
      ? result.then(check)
      : isObservable(result)
        ? lastValueFrom(result).then(check)
        : check(result);
  }

  handleRequest(err, user) {
    if (err || !user) {
      throw err || new UnauthorizedException();
    }
    return user;
  }
}

@Injectable()
export class JwtAuthGuard extends AuthGuard(AUTH_STRATEGY.JWT) {}
