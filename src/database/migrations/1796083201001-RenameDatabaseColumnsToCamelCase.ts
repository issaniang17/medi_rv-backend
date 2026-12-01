import type { MigrationInterface, QueryRunner } from 'typeorm';

const columnRenames = [
  ['users', 'first_name', 'firstName'],
  ['users', 'last_name', 'lastName'],
  ['users', 'is_active', 'isActive'],
  ['users', 'created_at', 'createdAt'],
  ['users', 'updated_at', 'updatedAt'],
  ['doctors', 'user_id', 'userId'],
  ['doctors', 'professional_number', 'professionalNumber'],
  ['doctors', 'establishment_name', 'establishmentName'],
  ['doctors', 'rejection_reason', 'rejectionReason'],
  ['doctors', 'created_at', 'createdAt'],
  ['doctors', 'updated_at', 'updatedAt'],
  ['services', 'doctor_id', 'doctorId'],
  ['services', 'created_at', 'createdAt'],
  ['services', 'updated_at', 'updatedAt'],
  ['doctor_availabilities', 'doctor_id', 'doctorId'],
  ['doctor_availabilities', 'start_time', 'startTime'],
  ['doctor_availabilities', 'end_time', 'endTime'],
  ['doctor_availabilities', 'created_at', 'createdAt'],
  ['doctor_availabilities', 'updated_at', 'updatedAt'],
  ['doctor_unavailabilities', 'doctor_id', 'doctorId'],
  ['doctor_unavailabilities', 'is_full_day', 'isFullDay'],
  ['doctor_unavailabilities', 'start_time', 'startTime'],
  ['doctor_unavailabilities', 'end_time', 'endTime'],
  ['doctor_unavailabilities', 'created_at', 'createdAt'],
  ['doctor_unavailabilities', 'updated_at', 'updatedAt'],
  ['appointments', 'patient_id', 'patientId'],
  ['appointments', 'doctor_id', 'doctorId'],
  ['appointments', 'service_id', 'serviceId'],
  ['appointments', 'start_time', 'startTime'],
  ['appointments', 'end_time', 'endTime'],
  ['appointments', 'price_at_booking', 'priceAtBooking'],
  ['appointments', 'created_at', 'createdAt'],
  ['appointments', 'updated_at', 'updatedAt'],
  ['password_reset_tokens', 'user_id', 'userId'],
  ['password_reset_tokens', 'token_hash', 'tokenHash'],
  ['password_reset_tokens', 'expires_at', 'expiresAt'],
  ['password_reset_tokens', 'used_at', 'usedAt'],
  ['password_reset_tokens', 'created_at', 'createdAt'],
] as const;

export class RenameDatabaseColumnsToCamelCase1796083201001 implements MigrationInterface {
  name = 'RenameDatabaseColumnsToCamelCase1796083201001';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, oldName, newName] of columnRenames) {
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME COLUMN "${oldName}" TO "${newName}"`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, oldName, newName] of [...columnRenames].reverse()) {
      await queryRunner.query(
        `ALTER TABLE "${table}" RENAME COLUMN "${newName}" TO "${oldName}"`,
      );
    }
  }
}
