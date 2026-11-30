package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Workspace;
import dev.chetaningulkar.capacity.persistence.entity.WorkspaceEntity;
import dev.chetaningulkar.capacity.persistence.repository.WorkspaceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Workspaces — the tenant boundary (story 7.10).
 *
 * The one every existing installation already has is `default`, created by V11 so the
 * NOT NULL columns could be applied in the same migration. Nothing may exist outside a
 * workspace, so there is no state in which a row belongs to nobody and is therefore
 * visible to everybody.
 */
@Service
public class WorkspaceService {

    /** Every row that existed before workspaces did belongs here. */
    public static final String DEFAULT_SLUG = "default";

    private final WorkspaceRepository repository;
    private final TeamAccessService teamAccessService;
    private final AuditService auditService;

    public WorkspaceService(WorkspaceRepository repository, TeamAccessService teamAccessService,
                            AuditService auditService) {
        this.repository = repository;
        this.teamAccessService = teamAccessService;
        this.auditService = auditService;
    }

    /**
     * The workspace a new team or account belongs to: the creator's own.
     *
     * Never a parameter. If a caller could name the workspace, creating a team in another
     * tenant would be a single field in a request body — the boundary has to come from who
     * is asking, not from what they asked for.
     */
    @Transactional(readOnly = true)
    public WorkspaceEntity currentWorkspace() {
        Long id = teamAccessService.currentWorkspaceId();
        if (id == null) {
            // No signed-in user: the seeder, the bootstrap, or a startup task. They belong
            // to the default workspace, which V11 guarantees exists.
            return repository.findBySlug(DEFAULT_SLUG).orElseThrow(() ->
                    new IllegalStateException("The default workspace is missing; V11 did not run."));
        }
        return repository.findById(id).orElseThrow(() ->
                new IllegalStateException("The signed-in user's workspace no longer exists."));
    }

    /**
     * Every workspace in the installation.
     *
     * Deliberately not exposed through the API. Listing tenants tells each of them how
     * many others there are and what they are called, which is information no tenant is
     * entitled to. This exists for administration at the console.
     */
    @Transactional(readOnly = true)
    public List<Workspace> listAll() {
        return repository.findAll().stream().map(WorkspaceService::toModel).toList();
    }

    @Transactional(readOnly = true)
    public Workspace current() {
        return toModel(currentWorkspace());
    }

    @Transactional
    public Workspace create(String name) {
        String trimmed = name == null ? "" : name.trim();
        if (trimmed.isEmpty()) {
            throw new ResponseStatusException(BAD_REQUEST, "A workspace needs a name.");
        }
        String slug = slugify(trimmed);
        if (repository.existsBySlug(slug)) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "A workspace with a similar name already exists.");
        }

        WorkspaceEntity entity = new WorkspaceEntity();
        entity.setName(trimmed);
        entity.setSlug(slug);
        WorkspaceEntity saved = repository.save(entity);
        auditService.record("WORKSPACE_CREATED", "Workspace", saved.getId(), "name=" + trimmed);
        return toModel(saved);
    }

    @Transactional(readOnly = true)
    public WorkspaceEntity requireBySlug(String slug) {
        return repository.findBySlug(slug).orElseThrow(() ->
                new ResponseStatusException(NOT_FOUND, "No workspace '" + slug + "'."));
    }

    /** Lower-case, hyphenated, URL-safe. */
    static String slugify(String name) {
        String slug = name.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return slug.isEmpty() ? "workspace" : slug;
    }

    private static Workspace toModel(WorkspaceEntity entity) {
        return new Workspace(entity.getId(), entity.getName(), entity.getSlug(), entity.getVersion());
    }
}
