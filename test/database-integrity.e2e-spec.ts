import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { DataSource, type QueryRunner } from 'typeorm';
import {
  Appointment,
  Doctor,
  DoctorAvailability,
  DoctorUnavailability,
  PasswordResetToken,
  Service,
  User,
} from '../src/database/entities/index.js';
import { InitialSchema1796083200000 } from '../src/database/migrations/1796083200000-InitialSchema.js';
import { RenameDatabaseColumnsToCamelCase1796083201001 } from '../src/database/migrations/1796083201001-RenameDatabaseColumnsToCamelCase.js';

const databaseName = 'medirdv_test';
const expectedMigrations = [
  'InitialSchema1796083200000',
  'RenameDatabaseColumnsToCamelCase1796083201001',
];
const expectedTables = [
  'appointments',
  'doctor_availabilities',
  'doctor_unavailabilities',
  'doctors',
  'password_reset_tokens',
  'services',
  'users',
  'typeorm_migrations',
].sort();

type AppointmentStatus =
  'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';

let dataSource: DataSource | undefined;
let queryRunner: QueryRunner | undefined;
let doctorAId: string;
let doctorBId: string;
let patientId: string;
let serviceAId: string;
let serviceBId: string;

function createTestDataSource(): DataSource {
  const connectionString = process.env.MEDIRDV_TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'MEDIRDV_TEST_DATABASE_URL doit pointer vers la base locale medirdv_test.',
    );
  }

  const url = new URL(connectionString);
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const localHosts = new Set(['127.0.0.1', 'localhost']);
  const parsedDatabaseName = decodeURIComponent(
    url.pathname.replace(/^\/+/, ''),
  );

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(
      'MEDIRDV_TEST_DATABASE_URL doit utiliser le protocole PostgreSQL.',
    );
  }
  if (!localHosts.has(host) || parsedDatabaseName !== databaseName) {
    throw new Error(
      'Refus de connexion : seule la base locale medirdv_test est autorisée.',
    );
  }
  if (
    url.searchParams.has('host') ||
    url.searchParams.has('port') ||
    url.searchParams.has('database') ||
    url.searchParams.has('dbname')
  ) {
    throw new Error(
      'Les paramètres de connexion alternatifs ne sont pas autorisés pour ce test.',
    );
  }
  if (!url.username || !url.password) {
    throw new Error(
      'MEDIRDV_TEST_DATABASE_URL doit contenir les identifiants du compte de test.',
    );
  }

  return new DataSource({
    type: 'postgres',
    host,
    port: url.port ? Number(url.port) : 5432,
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: databaseName,
    schema: 'public',
    ssl: false,
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    entities: [
      User,
      Doctor,
      Service,
      DoctorAvailability,
      DoctorUnavailability,
      Appointment,
      PasswordResetToken,
    ],
    migrations: [
      InitialSchema1796083200000,
      RenameDatabaseColumnsToCamelCase1796083201001,
    ],
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    migrationsRun: false,
    logging: false,
  });
}

function postgresErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  if ('driverError' in error) {
    return postgresErrorCode(error.driverError);
  }
  if ('code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

async function expectPostgresError(
  runner: QueryRunner,
  sql: string,
  parameters: unknown[],
  expectedCode: string,
): Promise<void> {
  const savepoint = 'expected_constraint_failure';
  await runner.query(`SAVEPOINT ${savepoint}`);

  let failed = false;
  let caughtError: unknown;
  try {
    await runner.query(sql, parameters);
  } catch (error) {
    failed = true;
    caughtError = error;
  }

  if (!failed) {
    await runner.query(`RELEASE SAVEPOINT ${savepoint}`);
    throw new Error(
      `Expected PostgreSQL error ${expectedCode}, but the statement succeeded.`,
    );
  }

  await runner.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
  await runner.query(`RELEASE SAVEPOINT ${savepoint}`);
  expect(postgresErrorCode(caughtError)).toBe(expectedCode);
}

async function createUser(runner: QueryRunner, label: string): Promise<string> {
  const rows = await runner.query(
    `INSERT INTO "users" ("firstName", "lastName", "email", "password", "phone")
     VALUES ($1, $2, $3, $4, $5) RETURNING "id"`,
    [
      label,
      'Test',
      `${label}-${randomUUID()}@example.test`,
      'not-a-real-password',
      '0000000000',
    ],
  );
  return String(rows[0].id);
}

async function createDoctor(
  runner: QueryRunner,
  label: string,
): Promise<string> {
  const userId = await createUser(runner, label);
  const rows = await runner.query(
    `INSERT INTO "doctors" (
       "userId", "specialty", "professionalNumber", "address", "city", "establishmentName"
     ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING "id"`,
    [
      userId,
      'Test',
      `PRO-${randomUUID()}`,
      'Test address',
      'Dakar',
      'Test clinic',
    ],
  );
  return String(rows[0].id);
}

async function createService(
  runner: QueryRunner,
  doctorId: string,
  label: string,
): Promise<string> {
  const rows = await runner.query(
    `INSERT INTO "services" ("doctorId", "name", "duration", "price")
     VALUES ($1, $2, $3, $4) RETURNING "id"`,
    [doctorId, label, 30, 5000],
  );
  return String(rows[0].id);
}

async function insertUnavailability(
  runner: QueryRunner,
  doctorId: string,
  date: string,
  isFullDay: boolean,
  startTime: string | null = null,
  endTime: string | null = null,
): Promise<void> {
  await runner.query(
    `INSERT INTO "doctor_unavailabilities"
       ("doctorId", "date", "isFullDay", "startTime", "endTime")
     VALUES ($1, $2, $3, $4, $5)`,
    [doctorId, date, isFullDay, startTime, endTime],
  );
}

async function insertAvailability(
  runner: QueryRunner,
  doctorId: string,
  startTime: string,
  endTime: string,
): Promise<void> {
  await runner.query(
    `INSERT INTO "doctor_availabilities" ("doctorId", "day", "startTime", "endTime")
     VALUES ($1, 'monday', $2, $3)`,
    [doctorId, startTime, endTime],
  );
}

async function insertAppointment(
  runner: QueryRunner,
  date: string,
  startTime: string,
  endTime: string,
  status: AppointmentStatus,
  doctorId = doctorAId,
  serviceId = serviceAId,
): Promise<void> {
  await runner.query(
    `INSERT INTO "appointments"
       ("patientId", "doctorId", "serviceId", "date", "startTime", "endTime",
        "priceAtBooking", "reason", "status")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      patientId,
      doctorId,
      serviceId,
      date,
      startTime,
      endTime,
      5000,
      'Integration test',
      status,
    ],
  );
}

beforeAll(async () => {
  dataSource = createTestDataSource();
  await dataSource.initialize();

  const identity = await dataSource.query(
    `SELECT current_database() AS database_name, host(inet_server_addr()) AS server_address`,
  );
  expect(identity[0].database_name).toBe(databaseName);
  expect(['127.0.0.1', '::1']).toContain(identity[0].server_address);

  const existingTables = await dataSource.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  const tableNames = existingTables.map(
    (row: { tablename: string }) => row.tablename,
  );

  if (tableNames.length > 0) {
    if (JSON.stringify(tableNames) !== JSON.stringify(expectedTables)) {
      throw new Error(
        'La base medirdv_test n’est pas vierge ou ne correspond pas au schéma attendu; aucun reset ne sera effectué.',
      );
    }

    const applied = await dataSource.query(
      `SELECT "name" FROM "typeorm_migrations" WHERE "name" = ANY($1::text[])`,
      [expectedMigrations],
    );
    if (
      applied.length !== expectedMigrations.length ||
      !expectedMigrations.every((name) =>
        applied.some((row: { name: string }) => row.name === name),
      )
    ) {
      throw new Error(
        'La base contient des tables mais ses migrations attendues ne sont pas toutes enregistrées; aucun reset ne sera effectué.',
      );
    }
  }

  await dataSource.runMigrations({ transaction: 'all' });

  const appliedMigrations = await dataSource.query(
    `SELECT "name" FROM "typeorm_migrations" ORDER BY "name"`,
  );
  expect(
    appliedMigrations.map((row: { name: string }) => row.name).sort(),
  ).toEqual([...expectedMigrations].sort());

  queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  doctorAId = await createDoctor(queryRunner, 'Doctor A');
  doctorBId = await createDoctor(queryRunner, 'Doctor B');
  patientId = await createUser(queryRunner, 'Patient');
  serviceAId = await createService(queryRunner, doctorAId, 'Service A');
  serviceBId = await createService(queryRunner, doctorBId, 'Service B');
});

afterAll(async () => {
  if (queryRunner?.isTransactionActive) {
    await queryRunner.rollbackTransaction();
  }
  if (queryRunner?.isReleased === false) {
    await queryRunner.release();
  }
  if (dataSource?.isInitialized) {
    await dataSource.destroy();
  }
});

describe('PostgreSQL initial migration constraints', () => {
  it('enforces availability, unavailability, appointment, and composite foreign-key rules', async () => {
    if (!queryRunner) {
      throw new Error(
        'The local PostgreSQL test connection is not initialized.',
      );
    }

    await insertUnavailability(
      queryRunner,
      doctorAId,
      '2035-01-01',
      false,
      '09:00',
      '10:00',
    );
    await insertUnavailability(
      queryRunner,
      doctorAId,
      '2035-01-01',
      false,
      '10:00',
      '11:00',
    );
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "doctor_unavailabilities"
         ("doctorId", "date", "isFullDay", "startTime", "endTime")
       VALUES ($1, $2, false, $3, $4)`,
      [doctorAId, '2035-01-01', '09:30', '10:30'],
      '23P01',
    );

    await insertUnavailability(queryRunner, doctorAId, '2035-01-02', true);
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "doctor_unavailabilities"
         ("doctorId", "date", "isFullDay", "startTime", "endTime")
       VALUES ($1, $2, false, $3, $4)`,
      [doctorAId, '2035-01-02', '12:00', '13:00'],
      '23P01',
    );

    await insertUnavailability(queryRunner, doctorAId, '2035-01-03', true);
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "doctor_unavailabilities" ("doctorId", "date", "isFullDay")
       VALUES ($1, $2, true)`,
      [doctorAId, '2035-01-03'],
      '23P01',
    );

    await insertUnavailability(
      queryRunner,
      doctorAId,
      '2035-01-04',
      false,
      '09:00',
      '10:00',
    );
    await insertUnavailability(
      queryRunner,
      doctorBId,
      '2035-01-04',
      false,
      '09:00',
      '10:00',
    );

    await insertAvailability(queryRunner, doctorAId, '09:00', '10:00');
    await insertAvailability(queryRunner, doctorAId, '10:00', '11:00');
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "doctor_availabilities" ("doctorId", "day", "startTime", "endTime")
       VALUES ($1, 'monday', $2, $3)`,
      [doctorAId, '09:30', '10:30'],
      '23P01',
    );

    await insertAppointment(
      queryRunner,
      '2035-04-01',
      '09:00',
      '10:00',
      'pending',
    );
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "appointments"
         ("patientId", "doctorId", "serviceId", "date", "startTime", "endTime",
          "priceAtBooking", "reason", "status")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        patientId,
        doctorAId,
        serviceAId,
        '2035-04-01',
        '09:30',
        '10:30',
        5000,
        'Conflict',
        'accepted',
      ],
      '23P01',
    );

    await insertAppointment(
      queryRunner,
      '2035-04-02',
      '09:00',
      '10:00',
      'accepted',
    );
    await expectPostgresError(
      queryRunner,
      `INSERT INTO "appointments"
         ("patientId", "doctorId", "serviceId", "date", "startTime", "endTime",
          "priceAtBooking", "reason", "status")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        patientId,
        doctorAId,
        serviceAId,
        '2035-04-02',
        '09:30',
        '10:30',
        5000,
        'Conflict',
        'pending',
      ],
      '23P01',
    );

    for (const status of ['rejected', 'cancelled', 'completed'] as const) {
      await insertAppointment(
        queryRunner,
        '2035-04-03',
        '09:00',
        '10:00',
        status,
      );
    }
    await insertAppointment(
      queryRunner,
      '2035-04-03',
      '09:30',
      '10:30',
      'pending',
    );

    await expectPostgresError(
      queryRunner,
      `INSERT INTO "appointments"
         ("patientId", "doctorId", "serviceId", "date", "startTime", "endTime",
          "priceAtBooking", "reason", "status")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        patientId,
        doctorAId,
        serviceBId,
        '2035-04-04',
        '09:00',
        '10:00',
        5000,
        'Wrong doctor',
        'pending',
      ],
      '23503',
    );
  });

  it('preserves booking prices and restricts deletion of referenced services', async () => {
    if (!queryRunner) {
      throw new Error(
        'The local PostgreSQL test connection is not initialized.',
      );
    }

    const unbookedServiceId = await createService(
      queryRunner,
      doctorAId,
      'Unbooked service',
    );
    const deleted = await queryRunner.query(
      `DELETE FROM "services" WHERE "id" = $1 RETURNING "id"`,
      [unbookedServiceId],
    );
    expect(deleted).toHaveLength(1);

    await insertAppointment(
      queryRunner,
      '2035-05-01',
      '09:00',
      '09:30',
      'pending',
      doctorAId,
      serviceAId,
    );
    await queryRunner.query(
      `UPDATE "services" SET "price" = $1 WHERE "id" = $2`,
      [20000, serviceAId],
    );
    const historicalPrices = await queryRunner.query(
      `SELECT appointments."priceAtBooking", services."price"
       FROM "appointments"
       INNER JOIN "services" ON services."id" = appointments."serviceId"
       WHERE appointments."date" = $1 AND appointments."serviceId" = $2`,
      ['2035-05-01', serviceAId],
    );
    expect(historicalPrices[0]).toMatchObject({
      priceAtBooking: 5000,
      price: 20000,
    });

    await expectPostgresError(
      queryRunner,
      `DELETE FROM "services" WHERE "id" = $1`,
      [serviceAId],
      '23503',
    );
  });
});
