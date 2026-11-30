package dev.chetaningulkar.capacity.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Story 4.2 — serves the API at {@code /api/v1} as well as {@code /api}.
 *
 * A version in the path is what lets a breaking change ship without breaking anybody: v2
 * appears alongside v1, callers move when they are ready, and v1 is withdrawn on a date
 * rather than by surprise. Without one there is no way to make an incompatible change at
 * all except to make it and see who complains.
 *
 * It is added as an alias rather than by re-mapping every controller, because re-mapping
 * would itself be the breaking change this story exists to make possible — every scripted
 * client and saved request calling {@code /api} would have broken on the day versioning
 * arrived, which is a poor advertisement for it. Both paths reach the same handlers; the
 * unversioned form is the implicit v1 and is documented as deprecated.
 *
 * The rewrite happens before Spring Security, so an authorisation rule written against
 * {@code /api/**} covers the versioned path too. Ordering this filter after the security
 * chain would leave {@code /api/v1/users} unmatched by the planner-only rule on
 * {@code /api/users/**} — the whole administration surface, open to any signed-in user.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ApiVersionFilter extends OncePerRequestFilter {

    static final String VERSIONED_PREFIX = "/api/v1/";
    private static final String UNVERSIONED_PREFIX = "/api/";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (!path.startsWith(VERSIONED_PREFIX)) {
            chain.doFilter(request, response);
            return;
        }

        String rewritten = UNVERSIONED_PREFIX + path.substring(VERSIONED_PREFIX.length());
        // Wrapped rather than forwarded: a forward restarts the filter chain, which would
        // re-run authentication and the rate limiter for a single request.
        chain.doFilter(new RewrittenPathRequest(request, rewritten), response);
    }

    /** Presents the unversioned path to everything downstream, including the security chain. */
    private static final class RewrittenPathRequest extends jakarta.servlet.http.HttpServletRequestWrapper {

        private final String path;

        private RewrittenPathRequest(HttpServletRequest request, String path) {
            super(request);
            this.path = path;
        }

        @Override
        public String getRequestURI() {
            return path;
        }

        @Override
        public String getServletPath() {
            return path;
        }

        @Override
        public StringBuffer getRequestURL() {
            StringBuffer url = super.getRequestURL();
            int start = url.indexOf(VERSIONED_PREFIX);
            if (start >= 0) {
                url.replace(start, start + VERSIONED_PREFIX.length(), UNVERSIONED_PREFIX);
            }
            return url;
        }
    }
}
