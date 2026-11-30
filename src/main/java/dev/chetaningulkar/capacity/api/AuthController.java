package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.LoginRequest;
import dev.chetaningulkar.capacity.api.dto.RefreshRequest;
import dev.chetaningulkar.capacity.api.dto.TokenResponse;
import dev.chetaningulkar.capacity.model.AppUser;
import dev.chetaningulkar.capacity.model.UserRole;
import dev.chetaningulkar.capacity.security.TokenService;
import dev.chetaningulkar.capacity.service.AuditService;
import dev.chetaningulkar.capacity.service.UserAccountService;
import jakarta.validation.Valid;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/**
 * Exchanges a password for tokens, and a refresh token for a new access token.
 *
 * This is the only endpoint that ever sees a password, which is the point: every other
 * request carries a short-lived bearer token instead. Under HTTP Basic the password
 * travelled on every single call, so it was replayed hundreds of times a session and each
 * one was another chance to leak it into a log or a proxy.
 *
 * Basic auth still works alongside this — scripted clients and the existing test suite
 * depend on it, and removing it in the same change would have meant rewriting both at
 * once. The browser uses tokens.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final TokenService tokenService;
    private final UserAccountService userAccountService;
    private final AuditService auditService;

    public AuthController(AuthenticationManager authenticationManager,
                          TokenService tokenService,
                          UserAccountService userAccountService,
                          AuditService auditService) {
        this.authenticationManager = authenticationManager;
        this.tokenService = tokenService;
        this.userAccountService = userAccountService;
        this.auditService = auditService;
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request) {
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.username(), request.password()));
        } catch (DisabledException ex) {
            // Worth saying plainly: "wrong password" would send somebody hunting for a
            // typo when an administrator has switched their account off.
            auditService.recordAs(request.username(), "LOGIN_DENIED", "Security", null, "account disabled");
            throw new ResponseStatusException(UNAUTHORIZED, "This account has been disabled.");
        } catch (AuthenticationException ex) {
            auditService.recordAs(request.username(), "LOGIN_FAILED", "Security", null, "bad credentials");
            throw new BadCredentialsException("Bad credentials");
        }

        AppUser user = userAccountService.findByUsername(request.username());
        if (user == null) {
            // Authentication passed, so this means the account vanished between the two
            // reads. Rare, but issuing a token for a user who no longer exists is worse.
            throw new ResponseStatusException(UNAUTHORIZED, "That account no longer exists.");
        }

        auditService.recordAs(user.username(), "LOGIN_SUCCEEDED", "Security", user.id(), null);
        return tokensFor(user);
    }

    /**
     * Exchanges a refresh token for a new access token.
     *
     * The role is read from the database rather than carried in the refresh token, so a
     * demotion or a disabled account takes effect at the next refresh instead of lingering
     * until the user happens to sign in again.
     */
    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest request) {
        String username = tokenService.usernameFromRefreshToken(request.refreshToken());
        AppUser user = userAccountService.findByUsername(username);

        if (user == null || !user.enabled()) {
            throw new ResponseStatusException(UNAUTHORIZED, "This account can no longer sign in.");
        }
        return tokensFor(user);
    }

    private TokenResponse tokensFor(AppUser user) {
        UserRole role = user.role();
        return new TokenResponse(
                tokenService.createAccessToken(user.username(), role),
                tokenService.createRefreshToken(user.username()),
                "Bearer",
                tokenService.accessTokenSeconds(),
                user.username(),
                role,
                List.of(role.name()),
                role == UserRole.PLANNER
        );
    }
}
