package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.CurrentUserResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Exposes the authenticated principal so the UI can drive navigation and permissions
 * from the server's view of the user rather than from a client-side guess.
 */
@RestController
@RequestMapping("/api")
public class CurrentUserController {

    private static final String PLANNER_AUTHORITY = "ROLE_PLANNER";

    @GetMapping("/me")
    public CurrentUserResponse currentUser(Authentication authentication) {
        List<String> roles = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(authority -> authority.startsWith("ROLE_") ? authority.substring(5) : authority)
                .sorted()
                .toList();

        boolean canWrite = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(PLANNER_AUTHORITY::equals);

        return new CurrentUserResponse(authentication.getName(), roles, canWrite);
    }
}

