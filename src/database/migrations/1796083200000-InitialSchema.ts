import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796083200000 implements MigrationInterface {
  name = 'InitialSchema1796083200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "btree_gist"');

    await queryRunner.query(`CREATE TYPE "users_gender_enum" AS ENUM ('male', 'female')`);
    await queryRunner.query(
      `CREATE TYPE "users_role_enum" AS ENUM ('patient', 'doctor', 'admin')`,
    );
    await queryRunner.query(
      `CREATE TYPE "doctors_status_enum" AS ENUM ('pending', 'approved', 'rejected')`,
    );
    await queryRunner.query(
      `CREATE TYPE "appointments_status_enum" AS ENUM ('pending', 'accepted', 'rejected', 'cancelled', 'completed')`,
    );

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "first_name" varchar(100) NOT NULL,
        "last_name" varchar(100) NOT NULL,
        "email" varchar(150) NOT NULL,
        "password" varchar(255) NOT NULL,
        "phone" varchar(30) NOT NULL,
        "gender" "users_gender_enum",
        "role" "users_role_enum" NOT NULL DEFAULT 'patient',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "doctors" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "specialty" varchar(100) NOT NULL,
        "professional_number" varchar(100) NOT NULL,
        "address" varchar(255) NOT NULL,
        "city" varchar(100) NOT NULL,
        "establishment_name" varchar(150) NOT NULL,
        "status" "doctors_status_enum" NOT NULL DEFAULT 'pending',
        "rejection_reason" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_8207e7889b50ee3695c2b8154ff" PRIMARY KEY ("id"),
        CONSTRAINT "uq_doctors_user_id" UNIQUE ("user_id"),
        CONSTRAINT "uq_doctors_professional_number" UNIQUE ("professional_number"),
        CONSTRAINT "fk_doctors_user" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "services" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "doctor_id" uuid NOT NULL,
        "name" varchar(150) NOT NULL,
        "description" text,
        "duration" integer NOT NULL,
        "price" integer NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"),
        CONSTRAINT "uq_services_id_doctor_id" UNIQUE ("id", "doctor_id"),
        CONSTRAINT "chk_services_duration_positive" CHECK ("duration" > 0),
        CONSTRAINT "chk_services_price_non_negative" CHECK ("price" >= 0),
        CONSTRAINT "fk_services_doctor" FOREIGN KEY ("doctor_id")
          REFERENCES "doctors" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "doctor_availabilities" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "doctor_id" uuid NOT NULL,
        "day" varchar(15) NOT NULL,
        "start_time" time NOT NULL,
        "end_time" time NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_2a42931ed0fe3c6934b737c503a" PRIMARY KEY ("id"),
        CONSTRAINT "chk_doctor_availabilities_day" CHECK (
          "day" IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
        ),
        CONSTRAINT "chk_doctor_availabilities_time_order" CHECK ("start_time" < "end_time"),
        CONSTRAINT "fk_doctor_availabilities_doctor" FOREIGN KEY ("doctor_id")
          REFERENCES "doctors" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "doctor_unavailabilities" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "doctor_id" uuid NOT NULL,
        "date" date NOT NULL,
        "is_full_day" boolean NOT NULL DEFAULT false,
        "start_time" time,
        "end_time" time,
        "reason" varchar(255),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_90ae0eb0580b51299bf0471a6c7" PRIMARY KEY ("id"),
        CONSTRAINT "chk_doctor_unavailabilities_full_day_or_range" CHECK (
          ("is_full_day" = true AND "start_time" IS NULL AND "end_time" IS NULL)
          OR
          ("is_full_day" = false AND "start_time" IS NOT NULL AND "end_time" IS NOT NULL AND "start_time" < "end_time")
        ),
        CONSTRAINT "fk_doctor_unavailabilities_doctor" FOREIGN KEY ("doctor_id")
          REFERENCES "doctors" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "appointments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "patient_id" uuid NOT NULL,
        "doctor_id" uuid NOT NULL,
        "service_id" uuid NOT NULL,
        "date" date NOT NULL,
        "start_time" time NOT NULL,
        "end_time" time NOT NULL,
        "price_at_booking" integer NOT NULL,
        "reason" text NOT NULL,
        "status" "appointments_status_enum" NOT NULL DEFAULT 'pending',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_4a437a9a27e948726b8bb3e36ad" PRIMARY KEY ("id"),
        CONSTRAINT "chk_appointments_time_order" CHECK ("start_time" < "end_time"),
        CONSTRAINT "chk_appointments_price_non_negative" CHECK ("price_at_booking" >= 0),
        CONSTRAINT "fk_appointments_patient" FOREIGN KEY ("patient_id")
          REFERENCES "users" ("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_appointments_doctor" FOREIGN KEY ("doctor_id")
          REFERENCES "doctors" ("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_appointments_doctor_service" FOREIGN KEY ("service_id", "doctor_id")
          REFERENCES "services" ("id", "doctor_id") ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "password_reset_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "token_hash" varchar(255) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_d16bebd73e844c48bca50ff8d3d" PRIMARY KEY ("id"),
        CONSTRAINT "uq_password_reset_tokens_token_hash" UNIQUE ("token_hash"),
        CONSTRAINT "fk_password_reset_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email_lower" ON "users" (lower("email"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_users_role_is_active" ON "users" ("role", "is_active")`,
    );
    await queryRunner.query(`CREATE INDEX "idx_doctors_status" ON "doctors" ("status")`);
    await queryRunner.query(
      `CREATE INDEX "idx_doctors_specialty_city" ON "doctors" ("specialty", "city")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_services_doctor_id" ON "services" ("doctor_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_doctor_availabilities_doctor_day" ON "doctor_availabilities" ("doctor_id", "day")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_doctor_unavailabilities_doctor_date" ON "doctor_unavailabilities" ("doctor_id", "date")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_doctor_date_status" ON "appointments" ("doctor_id", "date", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_appointments_patient_status" ON "appointments" ("patient_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_password_reset_tokens_user_id" ON "password_reset_tokens" ("user_id")`,
    );

    await queryRunner.query(`
      ALTER TABLE "doctor_availabilities"
      ADD CONSTRAINT "ex_doctor_availabilities_no_overlap"
      EXCLUDE USING gist (
        "doctor_id" WITH =,
        "day" WITH =,
        (tsrange(
          DATE '2000-01-01' + "start_time",
          DATE '2000-01-01' + "end_time",
          '[)'
        )) WITH &&
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "doctor_unavailabilities"
      ADD CONSTRAINT "ex_doctor_unavailabilities_no_overlap"
      EXCLUDE USING gist (
        "doctor_id" WITH =,
        "date" WITH =,
        (
          CASE
            WHEN "is_full_day" THEN
              tsrange("date"::timestamp, ("date" + 1)::timestamp, '[)')
            ELSE
              tsrange("date" + "start_time", "date" + "end_time", '[)')
          END
        ) WITH &&
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "appointments"
      ADD CONSTRAINT "ex_appointments_doctor_no_overlap"
      EXCLUDE USING gist (
        "doctor_id" WITH =,
        (tsrange("date" + "start_time", "date" + "end_time", '[)')) WITH &&
      )
      WHERE ("status" IN ('pending', 'accepted'))
    `);

    await queryRunner.query(
      `COMMENT ON COLUMN "services"."price" IS 'Montant entier exprimé en FCFA.'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "appointments"."price_at_booking" IS 'Tarif historique entier exprimé en FCFA.'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "appointments"."date" IS 'Date locale métier selon le fuseau Africa/Dakar.'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "password_reset_tokens"`);
    await queryRunner.query(`DROP TABLE "appointments"`);
    await queryRunner.query(`DROP TABLE "doctor_unavailabilities"`);
    await queryRunner.query(`DROP TABLE "doctor_availabilities"`);
    await queryRunner.query(`DROP TABLE "services"`);
    await queryRunner.query(`DROP TABLE "doctors"`);
    await queryRunner.query(`DROP TABLE "users"`);

    await queryRunner.query(`DROP TYPE "appointments_status_enum"`);
    await queryRunner.query(`DROP TYPE "doctors_status_enum"`);
    await queryRunner.query(`DROP TYPE "users_role_enum"`);
    await queryRunner.query(`DROP TYPE "users_gender_enum"`);
  }
}
