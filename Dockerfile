# KA Collection backend — Render-ready Docker build (Java 25).
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh
# Render injects $PORT; the app reads it via server.port=${PORT:4000}.
EXPOSE 4000
ENTRYPOINT ["./entrypoint.sh"]
