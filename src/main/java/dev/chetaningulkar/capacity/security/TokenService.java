package dev.chetaningulkar.capacity.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import dev.chetaningulkar.capacity.config.JwtProperties;
import dev.chetaningulkar.capacity.model.UserRole;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.springframework.http.HttpStatus.UNAUTHORIZED;

/**
 * Issues and reads the application's tokens.
 *
 * Built on Spring Security's own JWT support rather than a third-party library: signing,
 * parsing, clock skew and algorithm confusion are all handled by code that is already on
 * the classpath and already audited. HS256 with a shared secret is the right shape here
 * because one service both issues and verifies — asymmetric keys buy nothing until
 * somebody else needs to verify without being able to issue.
 *
 * Two token types, distinguished by a {@code type} claim:
 *
 *   * **access** — short-lived, carries the role, and is what every API call presents;
 *   * **refresh** — longer-lived, carries no role at all, and is only accepted by the
 *     refresh endpoint. Keeping the role out of it means a stolen refresh token cannot be
 *     replayed against the API directly, and a role change takes effect on the next
 *     refresh rather than whenever the user happens to sign in again.
 */
@Service
public class TokenService {

    static final String CLAIM_TYPE = "type";
    static final String CLAIM_ROLE = "role";
    static final String TYPE_ACCESS = "access";
    static final String TYPE_REFRESH = "refresh";

    /** HS256 needs at least 256 bits of key; a shorter secret is a silent downgrade. */
    private static final int MIN_SECRET_BYTES = 32;

    private final JwtProperties properties;
    private final JwtEncoder encoder;
    private final JwtDecoder decoder;

    public TokenService(JwtProperties properties) {
        this.properties = properties;
        byte[] secret = requireUsableSecret(properties.getSecret());
        SecretKeySpec key = new SecretKeySpec(secret, "HmacSHA256");
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        this.decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    }

    public String createAccessToken(String username, UserRole role) {
        return sign(username, TYPE_ACCESS, role, properties.getAccessTokenTtl().getSeconds());
    }

    public String createRefreshToken(String username) {
        return sign(username, TYPE_REFRESH, null, properties.getRefreshTokenTtl().getSeconds());
    }

    /**
     * Reads a refresh token and returns the subject.
     *
     * Checks the type explicitly: without it an access token would be accepted here, and
     * the short lifetime that makes access tokens safe to hold would buy nothing.
     */
    public String usernameFromRefreshToken(String token) {
        Jwt jwt = decode(token);
        if (!TYPE_REFRESH.equals(jwt.getClaimAsString(CLAIM_TYPE))) {
            throw new ResponseStatusException(UNAUTHORIZED, "That is not a refresh token");
        }
        return jwt.getSubject();
    }

    /**
     * The decoder the resource server validates incoming tokens with.
     *
     * Exposed so both paths use one configuration: Boot's own auto-configuration only
     * builds a decoder from `spring.security.oauth2.*` properties, and having it read a
     * second copy of the key is exactly how issuing and verifying drift apart.
     */
    public JwtDecoder decoder() {
        return decoder;
    }

    public Jwt decode(String token) {
        try {
            return decoder.decode(token);
        } catch (RuntimeException ex) {
            // Expired, tampered with, or signed by something else — all the same answer
            // to the caller, because distinguishing them helps an attacker more than a user.
            throw new ResponseStatusException(UNAUTHORIZED, "The token is not valid");
        }
    }

    public long accessTokenSeconds() {
        return properties.getAccessTokenTtl().getSeconds();
    }

    private String sign(String subject, String type, UserRole role, long ttlSeconds) {
        Instant now = Instant.now();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(properties.getIssuer())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(ttlSeconds))
                .subject(subject)
                .claim(CLAIM_TYPE, type);
        if (role != null) {
            claims.claim(CLAIM_ROLE, role.name());
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }

    /**
     * Refuses to start without a real signing key.
     *
     * A key committed to source is not a secret, and a token signed with a known key is
     * worth less than no token at all: anybody can mint one for any user and any role.
     */
    private byte[] requireUsableSecret(String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "JWT_SECRET is not set. Tokens cannot be signed without it.");
        }
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException(
                    "JWT_SECRET must be at least " + MIN_SECRET_BYTES
                            + " characters; HS256 needs 256 bits of key.");
        }
        return bytes;
    }
}
