package dev.chetaningulkar.capacity.config;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer.FrameOptionsConfig;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;

import java.util.Arrays;
import java.util.Set;

@Configuration
public class SecurityConfig {

    /** Values shipped in docs, compose files and the dev profile — never valid in a real environment. */
    private static final Set<String> WEAK_PASSWORDS =
            Set.of("admin123", "viewer123", "change-me-admin", "change-me-viewer", "password", "changeit");

    private final AppProperties appProperties;
    private final Environment environment;
    private final AuthenticationRateLimitFilter rateLimitFilter;
    private final JwtDecoder jwtDecoder;

    /** Published in this repository, so it must never be accepted outside dev. */
    private static final String DEV_SIGNING_KEY = "dev-only-signing-key-not-for-any-real-deployment";

    @Value("${jwt.secret:}")
    private String jwtSecret;

    public SecurityConfig(AppProperties appProperties, Environment environment,
                          AuthenticationRateLimitFilter rateLimitFilter,
                          JwtDecoder jwtDecoder) {
        this.appProperties = appProperties;
        this.environment = environment;
        this.rateLimitFilter = rateLimitFilter;
        this.jwtDecoder = jwtDecoder;
    }

    /**
     * Maps the token's `role` claim onto Spring's authorities.
     *
     * Without this the default converter looks for a `scope` claim and grants
     * `SCOPE_...`, so every `hasRole("PLANNER")` rule in this class would silently deny a
     * perfectly valid token.
     */
    private JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthorityPrefix("ROLE_");
        authorities.setAuthoritiesClaimName("role");

        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }

    /**
     * Exposed so {@link dev.chetaningulkar.capacity.api.AuthController} can verify a
     * password without the request itself being authenticated.
     */
    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration)
            throws Exception {
        return configuration.getAuthenticationManager();
    }

    private boolean isDevProfile() {
        return Arrays.asList(environment.getActiveProfiles()).contains("dev")
                || environment.getActiveProfiles().length == 0;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        boolean dev = isDevProfile();

        http
                // Ahead of the Basic auth filter, so a blocked caller never reaches
                // bcrypt and cannot use password checking as a workload amplifier.
                .addFilterBefore(rateLimitFilter, BasicAuthenticationFilter.class)
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> {
                })
                .authorizeHttpRequests(auth -> {
                    if (dev) {
                        // H2 console + API docs are exposed only in local development.
                        auth.requestMatchers("/h2-console/**").permitAll();
                        auth.requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll();
                    }
                    // Signing in cannot itself require being signed in.
                    auth.requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/refresh").permitAll();
                    auth.requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/info").permitAll();
                    auth.requestMatchers("/actuator/**").hasRole("PLANNER");
                    // The legacy snapshot restore replaces all installation data. Keep
                    // both endpoints disabled until an isolated, tenant-safe design exists.
                    auth.requestMatchers("/api/backup/**").denyAll();
                    // Anyone signed in may change their own password, including a VIEWER
                    // who has no other write permission at all.
                    auth.requestMatchers(HttpMethod.POST, "/api/users/me/password").authenticated();
                    // Account administration and the audit trail are planner-only in both
                    // directions: who exists and who did what is not viewer business.
                    auth.requestMatchers("/api/users/**", "/api/audit-events/**").hasRole("PLANNER");
                    // A POST that only reads. The scenario planner answers "what if?" and
                    // saves nothing, but the question is too structured for a query string,
                    // so it travels in a body. Asking a hypothetical about a plan is
                    // reading it: a Scrum Master who cannot edit the sprint still has to be
                    // able to argue about it with evidence. Named explicitly rather than
                    // loosening the rule for POSTs generally.
                    auth.requestMatchers(HttpMethod.POST, "/api/sprints/*/capacity/scenario")
                            .hasAnyRole("PLANNER", "VIEWER");
                    auth.requestMatchers(HttpMethod.GET, "/api/**").hasAnyRole("PLANNER", "VIEWER");
                    auth.requestMatchers("/api/**").hasRole("PLANNER");
                    // Everything left is the Angular bundle and its client-side routes. It
                    // has to load before the user can sign in, and it carries no data of its
                    // own — every read and write still goes through the rules above.
                    auth.requestMatchers(HttpMethod.GET, "/**").permitAll();
                    auth.anyRequest().authenticated();
                })
                // Both schemes, deliberately. The browser presents a bearer token;
                // scripted clients and the existing suite keep using Basic. Removing
                // Basic in the same change would have meant rewriting both at once.
                .httpBasic(basic -> {
                })
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt
                        .decoder(jwtDecoder)
                        .jwtAuthenticationConverter(jwtAuthenticationConverter())))
                .headers(headers -> {
                    // Baseline browser hardening. Cheap to add, and their absence is the
                    // first thing a security review flags.
                    headers.contentTypeOptions(contentType -> {
                    });
                    headers.referrerPolicy(referrer ->
                            referrer.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN));
                    headers.permissionsPolicyHeader(permissions ->
                            permissions.policy("camera=(), microphone=(), geolocation=(), payment=()"));

                    if (dev) {
                        // The H2 console renders inside a frame, so relax this locally only.
                        headers.frameOptions(FrameOptionsConfig::sameOrigin);
                    } else {
                        headers.frameOptions(FrameOptionsConfig::deny);
                        // HSTS only makes sense once traffic is actually served over TLS.
                        headers.httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31_536_000));
                        // The SPA is self-hosted, so everything may come from 'self'.
                        // 'unsafe-inline' is required for Angular's injected styles.
                        headers.contentSecurityPolicy(csp -> csp.policyDirectives(
                                "default-src 'self'; "
                                        + "script-src 'self'; "
                                        + "style-src 'self' 'unsafe-inline'; "
                                        + "img-src 'self' data:; "
                                        + "connect-src 'self'; "
                                        + "frame-ancestors 'none'; "
                                        + "base-uri 'self'; "
                                        + "form-action 'self'"));
                    }
                });

        return http.build();
    }

    /**
     * Authentication is backed by the {@code users} table via
     * {@link dev.chetaningulkar.capacity.service.DatabaseUserDetailsService}; the accounts
     * configured here only seed the first administrator of an empty database.
     *
     * @see dev.chetaningulkar.capacity.service.UserBootstrap
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /**
     * Refuses to start an unprotected deployment.
     *
     * A blank password would otherwise be encoded and accepted, so an environment that
     * forgot to set {@code APP_ADMIN_PASSWORD} would come up with a guessable account
     * holding full write access. Dev is exempt so a local checkout still just runs.
     */
    @PostConstruct
    void validateBootstrapCredentials() {
        requireUsableCredentials("admin", appProperties.getSecurity().getAdmin());
        requireUsableCredentials("viewer", appProperties.getSecurity().getViewer());
        requireRealSigningKey();
    }

    /**
     * Refuses to start on the development signing key outside dev.
     *
     * It is published in this repository, so a deployment using it would accept tokens
     * minted by anyone who can read the source — for any user, with any role.
     */
    private void requireRealSigningKey() {
        if (isDevProfile()) {
            return;
        }
        if (DEV_SIGNING_KEY.equals(jwtSecret)) {
            throw new IllegalStateException(
                    "JWT_SECRET is still the development key, which is public. Set a real one.");
        }
    }

    private void requireUsableCredentials(String role, AppProperties.Account account) {
        if (isDevProfile()) {
            return;
        }
        String username = account.getUsername();
        String password = account.getPassword();
        if (username == null || username.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "Missing %s credentials. Set APP_%s_USERNAME and APP_%s_PASSWORD before starting."
                            .formatted(role, role.toUpperCase(), role.toUpperCase()));
        }
        if (WEAK_PASSWORDS.contains(password)) {
            throw new IllegalStateException(
                    "The %s password is a known default. Set a real APP_%s_PASSWORD before starting."
                            .formatted(role, role.toUpperCase()));
        }
    }
}
