package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, Long> {

    Optional<UserEntity> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    List<UserEntity> findAllByOrderByUsernameAsc();
}
