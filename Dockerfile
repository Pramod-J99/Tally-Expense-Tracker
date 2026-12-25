FROM maven:3.9-eclipse-temurin-17-alpine AS build
COPY . /build/
RUN mvn -f /build/pom.xml -B -ntp clean verify

FROM eclipse-temurin:17-jre-alpine
COPY --from=build /build/target/tally.jar /app/tally.jar
USER 10001:10001
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=65.0","-jar","/app/tally.jar"]
