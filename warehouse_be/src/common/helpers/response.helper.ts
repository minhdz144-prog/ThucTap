import { HttpStatus, RESPONSE_STATUS } from '../constant';
export interface ResponseSuccess<T> {
  status: typeof RESPONSE_STATUS.SUCCESS;
  statusCode: number;
  message: string;
  data: T;
}

export interface ResponseError {
  status: typeof RESPONSE_STATUS.ERROR;
  statusCode: number;
  message: string;
  stack?: string | null;
}

export const responseSuccess = <T>(
  data: T,
  message: string,
  statusCode = HttpStatus.OK,
): ResponseSuccess<T> => {
  return {
    status: RESPONSE_STATUS.SUCCESS,
    statusCode,
    message,
    data,
  };
};

export const responseError = (
  message = 'Internal Server Error',
  statusCode = HttpStatus.INTERNAL_SERVER_ERROR,
  stack: string | null = null,
): ResponseError => {
  return {
    status: RESPONSE_STATUS.ERROR,
    statusCode,
    message,
    stack,
  };
};
