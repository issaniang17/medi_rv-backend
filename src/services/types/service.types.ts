export interface ServiceResponse {
  id: string;
  doctorId: string;
  name: string;
  description: string | null;
  duration: number;
  price: number;
}
