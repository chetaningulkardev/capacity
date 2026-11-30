# syntax=docker/dockerfile:1

# ---------- Stage 1: build the Angular frontend ----------
FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- Stage 2: build the Spring Boot backend ----------
FROM eclipse-temurin:25-jdk-alpine AS backend-build
WORKDIR /app
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x ./gradlew && ./gradlew dependencies --no-daemon || true
COPY src ./src
# Serve the built SPA from the Spring Boot jar
COPY --from=frontend-build /app/frontend/dist/capacity-frontend/browser ./src/main/resources/static
RUN ./gradlew bootJar --no-daemon -x test

# ---------- Stage 3: minimal runtime ----------
FROM eclipse-temurin:25-jre-alpine AS runtime
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=backend-build /app/build/libs/*-SNAPSHOT.jar app.jar
RUN mkdir -p /app/data && chown -R app:app /app
USER app
EXPOSE 8082
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:8082/actuator/health || exit 1
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar /app/app.jar"]

