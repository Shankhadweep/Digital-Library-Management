# Multi-stage Dockerfile for Spring Boot Digital Library Backend

# 1. Build Stage
FROM maven:3.9.6-eclipse-temurin-17-alpine AS builder
WORKDIR /build

# Cache dependencies by copying pom.xml first
COPY pom.xml .
RUN mvn dependency:resolve -B

# Copy source code and build executable JAR
COPY src ./src
RUN mvn clean package -DskipTests -B

# 2. Production Runtime Stage
FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

# Create non-root user for hardened security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser:appgroup

# Copy compiled JAR from builder stage
COPY --from=builder --chown=appuser:appgroup /build/target/*.jar app.jar

# Dynamic port assignment with fallback
ENV PORT=8081
EXPOSE 8081

# JVM flags tuned for container environments with memory limits
ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
