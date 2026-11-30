package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.model.WebhookEvent;
import dev.chetaningulkar.capacity.persistence.entity.WebhookEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WebhookRepository extends JpaRepository<WebhookEntity, Long> {

    List<WebhookEntity> findByTeamIdOrderByIdAsc(long teamId);

    List<WebhookEntity> findByTeamIdAndEventAndEnabledTrue(long teamId, WebhookEvent event);
}
