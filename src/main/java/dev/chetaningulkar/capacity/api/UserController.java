package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.ChangePasswordRequest;
import dev.chetaningulkar.capacity.api.dto.CreateUserRequest;
import dev.chetaningulkar.capacity.api.dto.UpdateUserRequest;
import dev.chetaningulkar.capacity.model.AppUser;
import dev.chetaningulkar.capacity.service.UserAccountService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Account administration.
 *
 * Every route except {@code /users/me/password} is planner-only, enforced in
 * {@link dev.chetaningulkar.capacity.config.SecurityConfig} rather than here so the rule
 * is visible in one place alongside the rest of the authorisation policy.
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserAccountService userAccountService;

    public UserController(UserAccountService userAccountService) {
        this.userAccountService = userAccountService;
    }

    @GetMapping
    public List<AppUser> list() {
        return userAccountService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AppUser create(@Valid @RequestBody CreateUserRequest request) {
        return userAccountService.create(request.username(), request.password(), request.role(),
                request.allTeams(), request.teamIds());
    }

    @PutMapping("/{id}")
    public AppUser update(@PathVariable long id, @RequestBody UpdateUserRequest request) {
        return userAccountService.update(id, request.role(), request.enabled(),
                request.allTeams(), request.teamIds());
    }

    /** A planner resetting somebody else's password; the current one is not required. */
    @PostMapping("/{id}/password")
    public void resetPassword(@PathVariable long id, @Valid @RequestBody ChangePasswordRequest request) {
        userAccountService.changePassword(id, request.currentPassword(), request.newPassword(), false);
    }

    /** A user changing their own password, which requires proving they know the current one. */
    @PostMapping("/me/password")
    public void changeOwnPassword(Authentication authentication, @Valid @RequestBody ChangePasswordRequest request) {
        AppUser self = userAccountService.findByUsername(authentication.getName());
        if (self == null) {
            throw new ResponseStatusException(NOT_FOUND, "No account found for the signed-in user");
        }
        userAccountService.changePassword(self.id(), request.currentPassword(), request.newPassword(), true);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable long id) {
        userAccountService.delete(id);
    }
}
