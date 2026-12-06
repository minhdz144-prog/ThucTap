import { type UserRole } from '@/constants';

export type { UserRole } from '@/constants';

export interface WmsUser {
  id: string;
  initials: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel?: string;
  roleShortLabel?: string;
  warehouse: string;
  lastActive: string;
  active: boolean;
}
