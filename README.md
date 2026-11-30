# Agile Capacity & Delivery Planning Platform

**Application name:** Capacity Management

A portfolio demonstration of Agile capacity planning and delivery governance. It models
team availability and sprint demand so planning decisions can be reviewed against explicit
assumptions instead of disconnected spreadsheets.

All included organizations, people, sprint records and planning scenarios are fictional
demonstration data. This repository does not establish ownership or publication rights for
any code or business material; confirm authorization before making it public. No distribution
license is asserted in this local preparation copy.

## Business problem and objectives

Capacity decisions are difficult to explain when availability, work allocation, delivery
history and risks are tracked in separate tools. The application brings those inputs
together to help planners:

- understand member and team capacity before sprint commitment;
- compare hypothetical changes without modifying the saved plan;
- coordinate dependencies, risks and actions across teams; and
- communicate forecast ranges and planning assumptions.

**Target users:** Scrum Masters, Agile delivery leads, project/program managers, team
planners and read-only stakeholders.

## Capabilities

- Teams, members, allocation percentages, sprints and configurable team planning defaults.
- Leave, training, ceremonies, weekday holidays, reserved hours and daily working-hour
  overrides as explicit capacity inputs.
- Sprint stories, commitments, burndown points, risks and retrospective actions.
- Capacity and utilization views, team health and skill coverage, CSV/PDF reports.
- What-if capacity scenarios and Monte Carlo completion forecasts.
- Cross-team dependencies, optional Jira REST integration and outbound webhook
  notifications.
- PLANNER/VIEWER roles, team-scoped access, workspace boundaries and an audit log.
- Backup and restore are **disabled** in this portfolio build: the legacy restore flow
  could replace data across workspaces.

## End-to-end planning workflow

1. Create a team, add members and set allocations and team planning defaults.
2. Create a sprint and record leave, training, ceremonies, holidays, reserved hours and
   any weekday-specific hours.
3. Review member and team gross, net and effective capacity before agreeing a commitment.
4. Compare scenarios (for example, additional leave or a changed focus factor) without
   saving changes to the plan.
5. Track stories, burndown, risks, actions and cross-team dependencies during delivery.
6. Use closed-sprint delivery history to review velocity and estimate backlog completion
   ranges; export supported reports where appropriate.

## Capacity calculation

For each member:

```text
Gross hours = working days × hours per day × allocation
              + sum((override hours − standard hours) × allocation)
Net hours   = max(0, gross hours − leave − training − ceremonies
                     − weekday holiday hours − reserved hours)
Effective   = net hours × focus factor
```

An override replaces the standard hours for one weekday; its adjustment is
`(override hours − standard hours) × allocation`. Weekend overrides are rejected.
Weekday holidays deduct `hours per day × allocation` per holiday. The calculation rounds
member figures to two decimals before summing team totals. Capacity is derived at read time;
the application does not persist calculated capacity. Scenario inputs are hypothetical and
do not change saved planning data.

## Statistical delivery forecasting

The completion forecast uses a seeded Monte Carlo bootstrap: 10,000 trials repeatedly
sample, with replacement, the team's own positive delivered-point totals from closed
sprints. It requires at least three eligible sprints and reports 50th, 70th, 85th and 95th
percentile sprint counts. It does not predict calendar dates. This is conventional
statistical simulation, **not AI or an LLM integration**.

## Multi-team planning and governance

Teams and users belong to a workspace; users can also be restricted to selected teams.
Sprint-owned records inherit their owning team's access scope. Planners manage planning
data, while viewers are read-only. The program view, dependency board, team health and
audit log support cross-team coordination. Backup/restore is unavailable until a
tenant-safe design is implemented.

## Architecture

```mermaid
flowchart LR
    U[Planner or viewer] --> SPA[Angular 18 SPA]
    SPA -->|JSON over HTTP| API[Spring Boot REST API]
    API --> SEC[Spring Security and team/workspace authorization]
    SEC --> SVC[Domain services and capacity/forecast calculations]
    SVC --> JPA[Spring Data JPA]
    JPA --> DB[(H2 local/test or PostgreSQL)]
    FLY[Flyway migrations] --> DB
    SVC -. optional .-> JIRA[Jira REST API]
    SVC -. optional outbound events .-> WH[Configured webhooks]
    DOCKER[Docker multi-stage image / Compose] -. packages .-> SPA
    DOCKER -. packages .-> API
```

The backend is layered as API controllers/DTOs → services → persistence. Flyway migrations
own the schema; Hibernate validates mappings rather than creating or changing tables. In
the packaged Docker deployment, the Angular bundle and API are served by the same
application.

## Technology stack

| Area | Technology |
|---|---|
| Backend | Java 21, Spring Boot 4.0.5, Spring MVC, Spring Data JPA, Spring Security |
| Database | H2 for local development/tests; PostgreSQL driver and profile support |
| Schema | Flyway migrations; Hibernate `ddl-auto=validate` |
| Build | Gradle wrapper 9.4.1 |
| Frontend | Angular 18.2.x, TypeScript 5.5.x, RxJS |
| Tests | JUnit 5/Spring Boot Test, Karma/Jasmine, Playwright |
| Deployment | Docker multi-stage build and Docker Compose |
| Integrations | Optional Jira REST API; configured outbound webhooks |

## Database design and API

The relational model includes workspaces, users and team scopes; teams and members;
sprints and planning inputs; stories, commitments and burndown; risks, retrospective
actions, dependencies, webhooks and audit events. The database is recreated from the
reviewable Flyway SQL files in `src/main/resources/db/migration`. Development demo records
are inserted by a dev-profile seeder; no local database file is included.

The REST API is rooted at `/api`. Controllers validate request DTOs and delegate business
rules to services. Login issues signed access/refresh tokens; JWT secrets and integration
credentials are configuration inputs, not repository defaults for deployment.
Jira integration is optional and disabled unless configured. Webhooks are optional
outbound notifications. Swagger UI is available only in the dev profile.

## Important technical decisions

- Capacity is calculated from explicit planning inputs rather than stored as a stale
  aggregate.
- Stories and governance records are persisted so delivery reporting is not browser-local.
- Forecasting uses completed team history and exposes percentile ranges rather than a
  single deterministic date.
- Flyway is the source of truth for schema evolution.
- Team/workspace checks live in services as well as role-based HTTP authorization.
- Backup and restore are disabled rather than exposing unsafe installation-wide behavior.

## Local setup

Prerequisites: JDK 21, Node.js 20+ (22 recommended), npm; Docker is optional.

Start the backend with an isolated in-memory database and fictional development data:

```bash
DB_URL='jdbc:h2:mem:portfolio;DB_CLOSE_DELAY=-1' ./gradlew bootRun
```

The API is at `http://localhost:8082`; the dev profile runs Flyway migrations and seeds
fictional demo records on first start. Start the frontend in another terminal:

```bash
cd frontend
npm ci
npm start
```

The UI is at `http://localhost:4201`. Local development credentials are defined in
`src/main/resources/application-dev.properties`; they are for local use only. To use
Compose, copy `.env.example` to `.env`, replace every placeholder with a unique secret,
then run `docker compose up --build`. Never commit `.env`.

## Screenshots

Screenshots are genuine captures from the running application with fictional data:

| View | Screenshot |
|---|---|
| Delivery overview dashboard | ![Delivery overview dashboard](docs/screenshots/01-delivery-overview.png) |
| Team capacity planning | ![Team capacity planning](docs/screenshots/02-team-capacity.png) |
| Multi-team program view | ![Multi-team program view](docs/screenshots/03-multi-team-program.png) |
| Scenario planning | ![Scenario planning](docs/screenshots/04-scenario-planning.png) |
| Monte Carlo delivery forecast | ![Monte Carlo delivery forecast](docs/screenshots/05-monte-carlo-forecast.png) |
| Cross-team dependencies | ![Cross-team dependencies](docs/screenshots/06-cross-team-dependencies.png) |
| Risk register | ![Risk register](docs/screenshots/07-risk-register.png) |

## Testing

```bash
./gradlew test
cd frontend && npm test
cd frontend && npm run build
```

End-to-end tests run against the packaged application and an isolated in-memory database:

```bash
cd frontend && npm ci && npm run build
cd .. && mkdir -p src/main/resources/static
cp -R frontend/dist/capacity-frontend/browser/. src/main/resources/static/
./gradlew bootJar
cd e2e && npm ci && npx playwright install chromium
npm test
```

The `portfolio-screenshots.spec.ts` test captures the seven images under `docs/screenshots`.
PostgreSQL schema tests require Docker/Testcontainers and may be skipped when Docker is
unavailable. Current validation results are reported with the portfolio preparation
handoff; historical test or coverage counts are intentionally not claimed here.

## Known limitations

- This is a demonstration application, not a production-certified enterprise service.
- Backup and restore are disabled pending tenant-safe semantics and recovery testing.
- The application has not been validated for horizontal scaling, production monitoring,
  disaster recovery or high availability.
- Optional Jira/webhook integrations require environment-specific configuration and
  authorization; they are not enabled by default.
- Forecasts are only as representative as the available closed-sprint history; they are
  sprint-count estimates, not delivery-date commitments.
- The sample data is illustrative and does not represent a real organization or validated
  operating results.

## Future roadmap

Priorities are production-scale security review, tenant-safe backup/recovery, stronger
integration validation, and operational deployment guidance. AI is not on the roadmap
unless a real business requirement justifies it.

## Portfolio use

This project can demonstrate requirements translation, Agile planning workflows,
capacity-model assumptions, cross-team governance, statistical forecasting and technical
delivery considerations. Any description of individual ownership, contribution, outcomes
or metrics must be confirmed by the author; this README makes no personal or business
impact claims.
