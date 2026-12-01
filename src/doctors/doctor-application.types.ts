import type { DoctorStatus, UserGender } from '../database/enums/index.js';

export interface DoctorApplicationResponse {
  account: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    gender: UserGender | null;
  };
  profile: {
    id: string;
    specialty: string;
    professionalNumber: string;
    address: string;
    city: string;
    establishmentName: string;
    status: DoctorStatus;
    rejectionReason: string | null;
    createdAt: Date;
  };
}
