import type { AuthSession } from '@/types/auth';

export interface LoginRequest {
  email: string;
  password: string;
}

export type LoginResponse = AuthSession;
