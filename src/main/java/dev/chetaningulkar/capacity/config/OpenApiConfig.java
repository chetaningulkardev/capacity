package dev.chetaningulkar.capacity.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Describes the API for {@code /swagger-ui} and {@code /v3/api-docs}.
 *
 * Declaring the Basic auth scheme matters: without it the generated page offers no way to
 * authenticate, so every "Try it out" returns 401 and the documentation looks broken.
 */
@Configuration
public class OpenApiConfig {

    private static final String BASIC_AUTH = "basicAuth";

    @Bean
    public OpenAPI capacityPlannerOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Capacity Management API")
                        .description("Sprint capacity planning: teams, members, sprints, stories and governance.")
                        .version("v1")
                        .license(new License().name("MIT")))
                .components(new Components().addSecuritySchemes(BASIC_AUTH,
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("basic")))
                .addSecurityItem(new SecurityRequirement().addList(BASIC_AUTH));
    }
}
