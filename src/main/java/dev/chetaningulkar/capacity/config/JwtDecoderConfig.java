package dev.chetaningulkar.capacity.config;

import dev.chetaningulkar.capacity.security.TokenService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jwt.JwtDecoder;

/**
 * Publishes the token decoder for the resource server.
 *
 * Spring Boot only auto-configures a {@link JwtDecoder} when
 * {@code spring.security.oauth2.resourceserver.*} is set, which would mean the signing
 * key living in two places. This hands over the decoder the issuer already built, so
 * verification cannot drift away from signing.
 */
@Configuration
public class JwtDecoderConfig {

    @Bean
    public JwtDecoder jwtDecoder(TokenService tokenService) {
        return tokenService.decoder();
    }
}
