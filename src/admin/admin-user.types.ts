import type { UserRole } from '../database/enums/index.js';

export interface AdminUserResponse {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
}

export interface AdminUserListResponse {
  data: AdminUserResponse[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
