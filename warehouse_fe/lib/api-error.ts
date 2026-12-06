import axios from 'axios';
import { ZodError } from 'zod';
import { HTTP_STATUS } from '@/constants';

export function getWmsErrorMessage(error: unknown): string {
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.';
  if (axios.isAxiosError<{ message?: string | string[]; error?: string }>(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(' ');
    if (message?.trim()) return message;
    if (error.response?.data?.error?.trim()) return error.response.data.error;
    if (error.response?.status === HTTP_STATUS.FORBIDDEN)
      return 'Bạn không có quyền thực hiện thao tác này (403 Forbidden).';
    if (error.response?.status === HTTP_STATUS.CONFLICT)
      return 'Dữ liệu bị xung đột hoặc đã được xử lý bởi phiên làm việc khác (409 Conflict).';
  }
  return error instanceof Error
    ? error.message
    : 'Không thể kết nối tới hệ thống. Vui lòng thử lại.';
}
