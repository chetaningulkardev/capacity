# Solution architecture

The application is a two-tier web system. In development the Angular client and Spring
Boot API run separately; the Docker image packages the built SPA with the API for
same-origin serving.

```mermaid
flowchart LR
    P[Planner / viewer] --> UI[Angular 18 SPA]
    UI -->|REST JSON| API[Spring Boot 4 API]
    API --> AUTH[Spring Security: JWT, roles, team/workspace scope]
    AUTH --> SVC[Service layer: planning rules and calculations]
    SVC --> JPA[Spring Data JPA]
    JPA --> DB[(H2 or PostgreSQL)]
    MIG[Flyway SQL migrations] --> DB
    SVC -. optional .-> JIRA[Jira REST]
    SVC -. optional outbound .-> HOOK[Webhooks]
    DOCKER[Docker / Compose] -. bundles .-> UI
    DOCKER -. packages .-> API
```

## Backend boundaries

| Layer | Responsibility |
|---|---|
| `api/` and `api/dto/` | HTTP endpoints, request validation and response mapping |
| `service/` | Transactions, authorization checks and business rules |
| `model/` | Domain/API records |
| `persistence/entity/` and `persistence/repository/` | JPA mappings and database access |
| `config/` and `security/` | Configuration, authentication and HTTP security |
| `demo/` | Fictional development-only sample data |

Controllers delegate to services; JPA entities stay inside persistence/service code.
Access checks follow team- or sprint-owned data to its owning team and workspace.
`PLANNER` and `VIEWER` roles control writes, while workspace/team scope limits which
records a user can reach.

## Data and integrations

Flyway SQL files under `src/main/resources/db/migration` own schema creation and upgrades.
Hibernate validates the mapping (`ddl-auto=validate`) and does not create schema. H2 is
used for local development and tests; PostgreSQL configuration and the driver are included.

Jira REST support is optional and environment-configured. Webhooks are optional outbound
notifications. Neither integration is required to run the core planning workflows.
Credentials and signing secrets are supplied through environment variables. Backup and
restore endpoints are intentionally disabled because the legacy restore behavior is not
tenant-safe.

## Key decisions and constraints

- Capacity is derived from planning inputs at request time.
- Monte Carlo estimates resample delivered points from closed sprints; this is statistical
  simulation, not an AI integration or a calendar-date prediction.
- Team/workspace authorization is checked in application services, not only in the UI.
- No production-scale high availability, recovery, scaling or operations design is claimed.
