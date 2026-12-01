import type { DoctorStatus, UserRole } from '../database/enums/index.js';

export interface AuthPrincipal {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  doctorStatus: DoctorStatus | null;
  rejectionReason: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: UserRole;
  doctorStatus: DoctorStatus | null;
}

export interface AuthenticatedProfile extends PublicUser {
  rejectionReason: string | null;
}

export interface LoginResponse {
  accessToken: string;
  user: PublicUser;
}
