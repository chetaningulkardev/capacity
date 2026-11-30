package dev.chetaningulkar.capacity.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.MappedSuperclass;
import org.springframework.data.annotation.CreatedBy;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedBy;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;

/**
 * Provenance carried by the row itself.
 *
 * {@code audit_events} records what happened; these four columns answer "who owns this and
 * when was it last touched?" without reading the whole trail. Both exist because they
 * answer different questions: the trail is chronological and append-only, this is current
 * state attached to the thing it describes.
 *
 * Populated by Spring Data's auditing listener rather than by hand, so no service can
 * forget to set them, and nothing can set them to a value of its choosing.
 *
 * Every field is nullable: rows that existed before the columns were added genuinely have
 * no known author, and inventing one would be worse than admitting it.
 */
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
public abstract class AuditableEntity {

    @CreatedDate
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at")
    private Instant updatedAt;

    @CreatedBy
    @Column(name = "created_by", length = 64, updatable = false)
    private String createdBy;

    @LastModifiedBy
    @Column(name = "updated_by", length = 64)
    private String updatedBy;

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }
}
