## Summary

<!-- What does this change do, and why? One or two sentences. -->

## Related

<!-- e.g. Closes #12 — backlog item 3.1 -->

## Type of change

- [ ] Bug fix
- [ ] New feature
- [ ] Refactor (no behaviour change)
- [ ] Documentation
- [ ] Build / CI / dependencies

## Scope

- [ ] Backend (Spring Boot)
- [ ] Frontend (Angular)
- [ ] Docs
- [ ] CI / tooling

## How this was verified

<!-- Commands run and what you observed. Screenshots for UI changes. -->

```
./gradlew build
cd frontend && npm run build && npm run test:ci
```

## Checklist

- [ ] Tests added or updated for the changed behaviour
- [ ] `./gradlew build` passes locally (including coverage verification)
- [ ] `npm run format:check` and `npm run build` pass in `frontend/`
- [ ] No unrelated reformatting in the diff
- [ ] API contract changes (records / endpoints) are called out above
- [ ] Docs (`README.md`, `docs/`) updated where behaviour changed
- [ ] No secrets, credentials or local database files committed

