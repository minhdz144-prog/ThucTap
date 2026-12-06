import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { mapKeysToCamelCase } from '../helpers/case-mapper.helper';

@Injectable()
export class CamelCaseResponseInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(map((data) => mapKeysToCamelCase(data)));
  }
}
