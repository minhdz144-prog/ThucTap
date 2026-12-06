import { VALIDATION_PATTERN } from '../../../../common/constant';
import { Matches } from 'class-validator';

export class UserIdParamDto {
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER, {
    message: 'id must be a positive integer',
  })
  id: string;
}

export class UserRoleAssignmentParamDto extends UserIdParamDto {
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER, {
    message: 'assignmentId must be a positive integer',
  })
  assignmentId: string;
}
