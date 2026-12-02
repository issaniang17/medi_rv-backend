<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Database and migrations

The backend uses explicit TypeORM migrations; schema synchronization and automatic
migration execution at application startup are disabled. Set `DATABASE_URL` in
`backend/.env` before using the migration commands. TLS certificate verification
is enabled for PostgreSQL connections and must remain enabled in production.
Database table names remain snake_case, while column names use the camelCase
property names declared by the entities. A forward migration applies this naming
convention to databases that already ran the initial schema migration.

```bash
# Build the CLI DataSource and inspect pending migrations
npm run migration:show

# Generate a migration after reviewing the entity changes
npm run migration:generate -- src/database/migrations/DescribeChange

# Run only after reviewing and approving the migration
npm run migration:run
```

Appointment and service prices are integer amounts in FCFA. Appointment dates
and times are interpreted in the `Africa/Dakar` business time zone.

On a pristine database, TypeORM's `migration:show` command creates its migration
tracking table. Do not use it to inspect Neon before approving the initial
migration; the command is safe to use after the migration has been reviewed or
once the tracking table already exists.

## Authentification

Le MVP utilise un JWT Bearer de 15 minutes. Configurez `JWT_ACCESS_SECRET` avec
au moins 32 octets aléatoires et gardez-le dans le gestionnaire de secrets de
l'environnement. La valeur de `.env.example` est un exemple à remplacer.

### Endpoints

- `POST /api/v1/auth/register` : crée uniquement un compte patient.
- `POST /api/v1/auth/login` : vérifie le mot de passe et renvoie le JWT ainsi
  que le profil public.
- `GET /api/v1/auth/me` : renvoie le profil authentifié, relu depuis la base.

Le client envoie le JWT dans `Authorization: Bearer <token>` et se déconnecte en
supprimant ce jeton. L'API utilise Passport pour valider la signature et
l'expiration, puis relit l'utilisateur et ses droits en base. Les routes
médecin doivent exiger le rôle `doctor`; seuls les profils `approved` sont
autorisés.

Les mots de passe gardent exactement leur casse et leurs caractères saisis.
Le backend exige au moins 16 caractères, refuse les valeurs de plus de 72 octets
UTF-8 et applique bcrypt avec un coût de 12.

Les jetons de renouvellement, les sessions persistantes, la vérification
d'email et la réinitialisation du mot de passe ne font pas partie du MVP. Aucune
migration de refresh tokens n'est incluse dans le schéma actuel.

## Candidatures médecins

- `POST /api/v1/doctors/applications` est public. Il crée un nouveau compte
  `doctor` actif et son profil `pending`; le rôle et le statut ne sont jamais
  acceptés depuis la requête.
- Le candidat peut se connecter et consulter son statut avec
  `GET /api/v1/auth/me`. Si le dossier est rejeté, le motif est visible
  uniquement dans ce profil authentifié et dans les réponses administratives.
- `GET /api/v1/admin/doctors/applications` est réservé aux administrateurs et
  retourne les dossiers `pending` par défaut. Le paramètre `status` permet de
  consulter aussi les dossiers `approved` ou `rejected`.
- `PATCH /api/v1/admin/doctors/:doctorId/status` permet d'approuver ou de
  rejeter un dossier en attente. Un motif est obligatoire pour un rejet.
- `PATCH /api/v1/admin/doctors/:doctorId/reopen` rouvre un dossier rejeté en le
  remettant à `pending` et en effaçant son ancien motif.

Un profil médecin doit être approuvé avant d'accéder aux routes métier réservées
aux médecins. Les candidatures sont créées dans une transaction; le mot de
passe utilise le même hash bcrypt que les autres comptes.

## Administrateur initial

Le seed crée le premier compte administrateur sans lancer de migration ni activer
la synchronisation du schéma. Copiez `.env.example` vers `.env` et renseignez
`DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`,
`ADMIN_LAST_NAME` et `ADMIN_PHONE`. Le mot de passe doit comporter au moins
16 caractères et ne pas dépasser 72 octets en UTF-8. L'email est nettoyé et
converti en minuscules avant son utilisation.

Exécutez la commande depuis `backend` :

```bash
npm run seed:admin
```

Le seed crée un compte avec le rôle `admin` et `isActive = true`. Si un compte
administrateur existe déjà pour cet email, la commande ne modifie aucune donnée.
Si l'email appartient à un compte d'un autre rôle, la commande échoue sans
promouvoir ce compte. La contrainte unique insensible à la casse en base protège
également contre les doublons.

Pour vérifier la création, consultez uniquement les champs non sensibles :

```sql
SELECT "id", "email", "role", "isActive"
FROM "users"
WHERE lower("email") = lower('admin@example.test');
```

Le mot de passe est haché avec bcrypt avant l'écriture. Le seed ne journalise ni
le mot de passe ni son hash. Ne transmettez pas de mot de passe comme argument
de ligne de commande. Pour les environnements partagés, fournissez les variables
via le gestionnaire de secrets de la plateforme plutôt que dans un fichier local.
Le fichier `.env` est ignoré par Git; ne versionnez jamais de secrets.

### Changer le mot de passe administrateur

Le seed initial ne réinitialise jamais le mot de passe d'un compte existant.
Pour le changer, renseignez `ADMIN_EMAIL` et `ADMIN_NEW_PASSWORD` dans
l'environnement d'exécution ou dans un fichier local non versionné, puis lancez :

```bash
npm run admin:password
```

Cette commande exige que l'email corresponde à un compte ayant le rôle
`admin`. Elle hache le nouveau mot de passe avec bcrypt et ne modifie que la
colonne du mot de passe. Elle n'accepte pas le mot de passe en argument et ne
journalise ni le mot de passe ni le hash. Supprimez la valeur temporaire de
`ADMIN_NEW_PASSWORD` après l'opération.

## Rendez-vous

- `GET /api/v1/doctors/:doctorId/appointment-slots?serviceId=...&from=...&to=...`
  est public. Les dates doivent former une période valide de 31 jours maximum.
  Les débuts de créneau sont espacés de 30 minutes; la durée et le tarif
  proviennent du service. Les absences et rendez-vous `pending` ou `accepted`
  sont exclus. Les dates et heures suivent `Africa/Dakar`.
- `POST /api/v1/appointments` est réservé au patient authentifié. Le corps
  contient `serviceId`, `date`, `startTime` et `reason`. Le médecin, l'heure de
  fin, le tarif historique et le statut `pending` sont déterminés par le serveur.
- `GET /api/v1/appointments/me` liste les rendez-vous du patient connecté.
- `GET /api/v1/doctors/me/appointments` liste ceux du médecin connecté.
- `GET /api/v1/appointments/:appointmentId` est accessible uniquement au patient
  propriétaire ou au médecin associé.
- Le médecin associé peut appeler `PATCH /api/v1/appointments/:appointmentId/accept`,
  `PATCH /api/v1/appointments/:appointmentId/reject`,
  `PATCH /api/v1/appointments/:appointmentId/cancel` ou
  `PATCH /api/v1/appointments/:appointmentId/complete`. Le refus ne prend pas de
  motif dans ce MVP. Le médecin peut annuler un rendez-vous `pending` ou
  `accepted`; il ne peut terminer un rendez-vous qu'après son heure de fin.
- Le patient peut appeler `PATCH /api/v1/appointments/:appointmentId/cancel`.
  Un rendez-vous `pending` peut être annulé à tout moment; un rendez-vous
  `accepted` peut l'être jusqu'à 24 heures avant son début.

La création et les changements de statut sont transactionnels. La réservation
verrouille le profil médecin comme le module Disponibilités, puis s'appuie aussi
sur la contrainte PostgreSQL d'exclusion des chevauchements. Une réservation
devenue concurrentiellement indisponible renvoie `409 Conflict`.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observer](https://observer.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
