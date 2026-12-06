import { VALIDATION_PATTERN } from '../../../../common/constant';
import { Matches } from 'class-validator';

export class RoleIdParamDto {
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER, {
    message: 'id must be a positive integer',
  })
  id: string;
}
