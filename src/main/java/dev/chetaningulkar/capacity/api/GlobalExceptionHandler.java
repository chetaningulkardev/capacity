package dev.chetaningulkar.capacity.api;

import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.net.URI;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Translates every exception into an RFC 7807 {@code application/problem+json} response
 * so the frontend has one stable error contract to code against.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(error ->
                fieldErrors.putIfAbsent(error.getField(), error.getDefaultMessage()));

        ProblemDetail problem = base(HttpStatus.BAD_REQUEST, "Validation failed",
                "One or more fields are invalid.");
        problem.setProperty("errors", fieldErrors);
        return problem;
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraintViolation(ConstraintViolationException ex) {
        return base(HttpStatus.BAD_REQUEST, "Validation failed", ex.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ProblemDetail handleIllegalArgument(IllegalArgumentException ex) {
        return base(HttpStatus.BAD_REQUEST, "Invalid request", ex.getMessage());
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail handleResponseStatus(ResponseStatusException ex) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        if (status == null) {
            status = HttpStatus.INTERNAL_SERVER_ERROR;
        }
        String detail = ex.getReason() == null ? status.getReasonPhrase() : ex.getReason();
        return base(status, status.getReasonPhrase(), detail);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleDataIntegrityViolation(DataIntegrityViolationException ex) {
        // A database constraint (unique key or CHECK) rejected the write. The driver
        // message leaks schema detail, so it is logged rather than returned.
        log.warn("Database constraint violation", ex);
        return base(HttpStatus.CONFLICT, "Conflict",
                "The request conflicts with existing data or violates a data rule.");
    }

    /**
     * Sign-in was refused.
     *
     * Without this the catch-all below answers 500 and logs a stack trace for every
     * mistyped password — which is both a lie about whose fault it was and a way to fill
     * the log with noise that hides real failures.
     *
     * The message is deliberately the same whether the username exists or not: telling
     * them apart hands an attacker a way to enumerate accounts.
     */
    @ExceptionHandler(AuthenticationException.class)
    public ProblemDetail handleAuthentication(AuthenticationException ex) {
        log.debug("Authentication failed", ex);
        return base(HttpStatus.UNAUTHORIZED, "Unauthorized",
                "That username and password were not accepted.");
    }

    /**
     * Somebody else changed the record between this client reading it and saving it.
     *
     * Answered as a conflict with an instruction rather than a 500, because the fix is
     * something the user can act on: reload and reapply the change. Silently accepting
     * the write is what used to happen, and it lost the other person's edit.
     */
    @ExceptionHandler(OptimisticLockingFailureException.class)
    public ProblemDetail handleOptimisticLocking(OptimisticLockingFailureException ex) {
        log.debug("Optimistic locking conflict", ex);
        return base(HttpStatus.CONFLICT, "Conflict",
                "Somebody else changed this while you were editing it. Reload and apply your change again.");
    }

    /*
     * Spring MVC raises the exceptions below for ordinary client mistakes — a malformed
     * body, an unknown enum value, a non-numeric path variable. Without explicit handlers
     * the catch-all further down would answer 500 and log a stack trace for each one.
     */

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ProblemDetail handleUnreadableBody(HttpMessageNotReadableException ex) {
        log.debug("Unreadable request body", ex);
        return base(HttpStatus.BAD_REQUEST, "Malformed request",
                "The request body could not be read. Check the JSON syntax, field types and enum values.");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ProblemDetail handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return base(HttpStatus.BAD_REQUEST, "Invalid request",
                "Parameter '" + ex.getName() + "' has an invalid value.");
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ProblemDetail handleMissingParameter(MissingServletRequestParameterException ex) {
        return base(HttpStatus.BAD_REQUEST, "Invalid request",
                "Required parameter '" + ex.getParameterName() + "' is missing.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ProblemDetail handleMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return base(HttpStatus.METHOD_NOT_ALLOWED, "Method not allowed",
                "Method " + ex.getMethod() + " is not supported by this endpoint.");
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ProblemDetail handleMediaTypeNotSupported(HttpMediaTypeNotSupportedException ex) {
        return base(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Unsupported media type",
                "Content type " + ex.getContentType() + " is not supported by this endpoint.");
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ProblemDetail handleNoResource(NoResourceFoundException ex) {
        return base(HttpStatus.NOT_FOUND, "Not found", "No endpoint for " + ex.getResourcePath() + ".");
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception ex) {
        log.error("Unhandled exception", ex);
        return base(HttpStatus.INTERNAL_SERVER_ERROR, "Internal server error",
                "An unexpected error occurred. Please try again.");
    }

    private ProblemDetail base(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setType(URI.create("https://capacity-management.dev/problems/" + status.value()));
        problem.setProperty("timestamp", Instant.now().toString());
        return problem;
    }
}

