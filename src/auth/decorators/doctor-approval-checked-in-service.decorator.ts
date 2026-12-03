import { SetMetadata } from '@nestjs/common';
import { DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY } from '../auth.constants.js';

export const DoctorApprovalCheckedInService = (): MethodDecorator =>
  SetMetadata(DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY, true);
