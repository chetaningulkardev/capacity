package dev.chetaningulkar.capacity.api;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import java.util.Arrays;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.lang.reflect.Method;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Story 4.3 — the API surface and the database schema are separate types.
 *
 * Controllers return records from {@code model}; JPA entities live in
 * {@code persistence.entity} and never leave the persistence layer. That separation is
 * what lets a column be renamed without changing the JSON, and — more importantly — stops
 * a lazy association being serialised, which turns one request into a query per row and
 * exposes whatever the entity graph happens to reach.
 *
 * The separation already holds. This test exists because nothing enforced it: returning an
 * entity from a new endpoint compiles, passes every other test, and reads as a shortcut
 * rather than a mistake. It is checked by reflection over the real controller classes, so
 * it cannot drift from what is actually deployed.
 */
@DisplayName("API boundary")
class ApiBoundaryTests {

    private static final String CONTROLLER_PACKAGE = "dev.chetaningulkar.capacity.api";
    private static final String ENTITY_PACKAGE = "dev.chetaningulkar.capacity.persistence";

    @Test
    @DisplayName("no controller returns a persistence entity")
    void noControllerReturnsAnEntity() {
        List<String> leaks = new ArrayList<>();

        for (Class<?> controller : controllers()) {
            for (Method method : controller.getDeclaredMethods()) {
                for (Type type : returnTypes(method)) {
                    if (type instanceof Class<?> returned
                            && returned.getName().startsWith(ENTITY_PACKAGE)) {
                        leaks.add(controller.getSimpleName() + "." + method.getName()
                                + " returns " + returned.getSimpleName());
                    }
                }
            }
        }

        assertThat(leaks)
                .as("controllers must return model records, not persistence entities")
                .isEmpty();
    }

    @Test
    @DisplayName("no controller accepts a persistence entity as a request body")
    void noControllerAcceptsAnEntity() {
        List<String> leaks = new ArrayList<>();

        for (Class<?> controller : controllers()) {
            for (Method method : controller.getDeclaredMethods()) {
                for (Class<?> parameter : method.getParameterTypes()) {
                    if (parameter.getName().startsWith(ENTITY_PACKAGE)) {
                        // Binding a request straight onto an entity is how a client gets to
                        // set an id, a version or an audit column the server owns.
                        leaks.add(controller.getSimpleName() + "." + method.getName()
                                + " accepts " + parameter.getSimpleName());
                    }
                }
            }
        }

        assertThat(leaks).isEmpty();
    }

    @Test
    @DisplayName("every endpoint that creates a resource answers 201")
    void creationsAnswer201() {
        List<String> wrong = new ArrayList<>();

        for (Class<?> controller : controllers()) {
            for (Method method : controller.getDeclaredMethods()) {
                if (!method.isAnnotationPresent(PostMapping.class) || !creates(method)) {
                    continue;
                }
                ResponseStatus status = method.getAnnotation(ResponseStatus.class);
                if (status == null || status.value() != HttpStatus.CREATED) {
                    wrong.add(controller.getSimpleName() + "." + method.getName());
                }
            }
        }

        // Defect D6: four endpoints answered 201 and seven answered 200 for the same kind
        // of operation, which leaves a client either checking for both or picking one and
        // being wrong half the time. Checked by reflection so a new endpoint cannot
        // reintroduce the split silently.
        assertThat(wrong)
                .as("POST endpoints that create a resource must be annotated @ResponseStatus(CREATED)")
                .isEmpty();
    }

    /**
     * True for a POST that creates a resource, as opposed to one that runs a command.
     *
     * Distinguished by name rather than by path: `login`, `restore`, `simulate` and the
     * Jira import all POST and none of them create anything addressable, so 201 would be a
     * lie about a resource the client cannot then fetch.
     */
    private static boolean creates(Method method) {
        if (method.getReturnType() == void.class) {
            return false;
        }
        String name = method.getName().toLowerCase();
        return name.startsWith("create") || name.startsWith("add") || name.startsWith("raise");
    }

    @Test
    @DisplayName("no endpoint exposes workspaces")
    void noEndpointExposesWorkspaces() {
        List<String> exposed = new ArrayList<>();

        for (Class<?> controller : controllers()) {
            RequestMapping classMapping = controller.getAnnotation(RequestMapping.class);
            String base = classMapping == null || classMapping.value().length == 0
                    ? "" : classMapping.value()[0];
            for (Method method : controller.getDeclaredMethods()) {
                for (String path : pathsOf(method)) {
                    if ((base + path).toLowerCase().contains("workspace")) {
                        exposed.add(controller.getSimpleName() + "." + method.getName());
                    }
                }
                if (Arrays.stream(method.getParameterTypes())
                        .anyMatch(type -> type.getSimpleName().toLowerCase().contains("workspace"))) {
                    exposed.add(controller.getSimpleName() + "." + method.getName() + " (parameter)");
                }
            }
        }

        // Story 7.10. A caller who can name a workspace can create a team inside another
        // tenant, and a caller who can switch one has defeated the boundary entirely. The
        // workspace comes from *who is asking* — resolved server-side from the signed-in
        // user — and never from what they asked for. Workspaces are administered at the
        // console rather than over HTTP, and this is what keeps that true.
        assertThat(exposed)
                .as("no HTTP endpoint may name, create or switch a workspace")
                .isEmpty();
    }

    private static List<String> pathsOf(Method method) {
        List<String> paths = new ArrayList<>();
        GetMapping get = method.getAnnotation(GetMapping.class);
        PostMapping post = method.getAnnotation(PostMapping.class);
        if (get != null) paths.addAll(List.of(get.value()));
        if (post != null) paths.addAll(List.of(post.value()));
        return paths;
    }

    @Test
    @DisplayName("the check actually found the controllers")
    void theScanFoundSomething() {
        // Without this, a package rename would silently turn both tests above into
        // assertions over an empty list, which pass for the wrong reason.
        assertThat(controllers()).hasSizeGreaterThan(5);
    }

    /** The return type, plus its type arguments, so `List<Entity>` is caught too. */
    private static List<Type> returnTypes(Method method) {
        List<Type> types = new ArrayList<>();
        types.add(method.getReturnType());
        if (method.getGenericReturnType() instanceof ParameterizedType parameterized) {
            types.addAll(List.of(parameterized.getActualTypeArguments()));
        }
        return types;
    }

    private static List<Class<?>> controllers() {
        try {
            // Every root, not just the first: this package exists in both the main and
            // the test output directories, and `getResource` returns whichever comes
            // first. It returned the test one, so the scan found only these tests and the
            // assertions passed over an empty list — which is the failure the third test
            // in this class exists to catch, and did.
            List<Class<?>> found = new ArrayList<>();
            Enumeration<URL> roots = ApiBoundaryTests.class.getClassLoader()
                    .getResources(CONTROLLER_PACKAGE.replace('.', '/'));

            while (roots.hasMoreElements()) {
                Path directory = Path.of(roots.nextElement().toURI());
                try (Stream<Path> files = Files.list(directory)) {
                    files.map(path -> path.getFileName().toString())
                            .filter(name -> name.endsWith(".class") && !name.contains("$"))
                            .map(name -> CONTROLLER_PACKAGE + "." + name.substring(0, name.length() - 6))
                            .map(ApiBoundaryTests::load)
                            .filter(type -> type.isAnnotationPresent(RestController.class))
                            .forEach(found::add);
                }
            }
            return found;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static Class<?> load(String name) {
        try {
            return Class.forName(name);
        } catch (ClassNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }
}
