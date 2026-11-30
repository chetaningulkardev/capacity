package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Authenticates against the {@code users} table.
 *
 * This replaces an {@code InMemoryUserDetailsManager} holding exactly two accounts read
 * from environment variables, which meant accounts could only be added by redeploying and
 * every action was attributed to one of two shared logins.
 */
@Service
public class DatabaseUserDetailsService implements UserDetailsService {

    private final UserRepository repository;

    public DatabaseUserDetailsService(UserRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        UserEntity entity = repository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new UsernameNotFoundException("Unknown user: " + username));
        return User.withUsername(entity.getUsername())
                .password(entity.getPasswordHash())
                .roles(entity.getRole().name())
                .disabled(!entity.isEnabled())
                .build();
    }
}
