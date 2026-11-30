package dev.chetaningulkar.capacity.persistence.entity;

import dev.chetaningulkar.capacity.model.WebhookEvent;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/** Where to post notifications (story 7.9). */
@Entity
@Table(name = "webhooks")
public class WebhookEntity extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private TeamEntity team;

    @Column(nullable = false, length = 80)
    private String label;

    /**
     * The destination, which is also the credential.
     *
     * Anyone holding a Slack or Teams incoming-webhook URL can post into that channel, so
     * this never leaves the persistence layer — the API returns a hint, not the URL.
     */
    @Column(nullable = false, length = 500)
    private String url;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private WebhookEvent event;

    @Column(nullable = false)
    private boolean enabled = true;

    @Version
    private long version;

    public Long getId() {
        return id;
    }

    public TeamEntity getTeam() {
        return team;
    }

    public void setTeam(TeamEntity team) {
        this.team = team;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getUrl() {
        return url;
    }

    public void setUrl(String url) {
        this.url = url;
    }

    public WebhookEvent getEvent() {
        return event;
    }

    public void setEvent(WebhookEvent event) {
        this.event = event;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public long getVersion() {
        return version;
    }
}
