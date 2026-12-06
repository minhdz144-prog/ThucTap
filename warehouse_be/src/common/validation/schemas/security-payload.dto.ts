import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';
import { TOKEN_TYPE, VALIDATION_PATTERN } from '../../constant';
import { Identifier } from '../numeric-contract';

export class PositiveIntegerStringDto {
  @Identifier()
  value: string;
}

export class AccessTokenPayloadDto {
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  id: string;

  @IsString()
  @IsNotEmpty()
  username: string;

  @IsOptional()
  @IsString()
  fullName: string | null;

  @IsOptional()
  @IsString()
  role: string | null;

  @IsOptional()
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  warehouseId: string | null;

  @IsArray()
  @IsString({ each: true })
  permissions: string[];

  @IsIn([TOKEN_TYPE.ACCESS])
  type: typeof TOKEN_TYPE.ACCESS;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  tokenVersion: number;
}

export class RefreshTokenPayloadDto {
  @Matches(VALIDATION_PATTERN.POSITIVE_INTEGER)
  userId: string;

  @IsIn([TOKEN_TYPE.REFRESH])
  type: typeof TOKEN_TYPE.REFRESH;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  tokenVersion: number;
}
