package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.UserRole;

import java.util.List;

/**
 * What a successful sign-in returns.
 *
 * The identity travels with the tokens so the client does not have to decode a JWT to
 * render its own navigation — reading claims in the browser invites treating them as
 * trusted, and only the server's verification of the signature actually is.
 *
 * @param expiresIn seconds until the access token stops working, so a client can refresh
 *                  before a request fails rather than after
 */
public record TokenResponse(
        String accessToken,
        String refreshToken,
        String tokenType,
        long expiresIn,
        String username,
        UserRole role,
        List<String> roles,
        boolean canWrite
) {
}
