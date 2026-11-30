package dev.chetaningulkar.capacity.model;

/**
 * A tenant boundary (story 7.10).
 *
 * Teams, users and the audit trail belong to exactly one workspace and nothing crosses.
 * Everything else hangs off a team, so scoping teams scopes the rest of the graph.
 */
public record Workspace(Long id, String name, String slug, long version) {
}
