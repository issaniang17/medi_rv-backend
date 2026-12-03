import type { DoctorStatus, UserGender } from '../database/enums/index.js';
import type { AdminUserResponse } from './admin-user.types.js';

export interface AdminCreatedUserResponse extends AdminUserResponse {
  gender: UserGender | null;
  doctorProfile: {
    id: string;
    specialty: string;
    professionalNumber: string;
    address: string;
    city: string;
    establishmentName: string;
    status: DoctorStatus;
  } | null;
}
