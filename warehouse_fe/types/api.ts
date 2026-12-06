export interface ApiResponse<T = unknown> {
  data: T;
  message: string;
  status: 'success';
  statusCode: number;
}

export interface ApiError {
  message: string;
  status: 'error';
  statusCode: number;
  stack?: string | null;
}
