package dev.chetaningulkar.capacity.service;

import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * One phrasing for every "does not exist" answer the API gives.
 *
 * The message format ({@code "Sprint not found: 42"}) is part of the error contract the
 * frontend renders, so it lives in one place rather than being retyped per service.
 */
final class NotFound {

    private NotFound() {
    }

    static ResponseStatusException of(String entity, Object id) {
        return new ResponseStatusException(NOT_FOUND, entity + " not found: " + id);
    }

    static ResponseStatusException team(Object id) {
        return of("Team", id);
    }

    static ResponseStatusException member(Object id) {
        return of("Member", id);
    }

    static ResponseStatusException sprint(Object id) {
        return of("Sprint", id);
    }
}
