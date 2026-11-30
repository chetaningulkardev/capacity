# Contributing

This is a local portfolio-preparation copy. Before proposing or publishing changes,
confirm authorization to use the underlying code and material.

## Prerequisites

- JDK 21
- Node.js 20+ and npm
- Docker only for container or PostgreSQL/Testcontainers checks

## Run and validate

```bash
DB_URL='jdbc:h2:mem:portfolio;DB_CLOSE_DELAY=-1' ./gradlew bootRun
```

In another terminal:

```bash
cd frontend
npm ci
npm start
```

Relevant checks:

```bash
./gradlew test
cd frontend && npm test
cd frontend && npm run build
```

## Change conventions

- Keep business rules and team/workspace access checks in backend services.
- Add Flyway migrations for schema changes; do not rely on Hibernate schema creation.
- Keep sample records fictional and avoid committing `.env`, databases, generated files or
  personal/confidential material.
- Add focused tests for changed behavior and report checks that were not run.
