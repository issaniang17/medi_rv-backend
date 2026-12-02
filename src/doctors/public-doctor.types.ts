export interface PublicDoctorResponse {
  id: string;
  firstName: string;
  lastName: string;
  specialty: string;
  professionalNumber: string;
  city: string;
  establishmentName: string;
  address: string;
  phone: string;
}

export interface PublicDoctorListResponse {
  data: PublicDoctorResponse[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
