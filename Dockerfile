FROM maven:3.9-eclipse-temurin-17-alpine AS build
WORKDIR /build
COPY pom.xml ./
COPY src ./src
RUN mvn -B -ntp clean verify

FROM eclipse-temurin:17-jre-alpine
RUN --mount=type=bind,from=build,source=/build/target,target=/package \
    apk add --no-cache tesseract-ocr tesseract-ocr-data-eng && \
    tesseract --list-langs | grep -qx eng && \
    mkdir -p /app && cp /package/tally.jar /app/tally.jar && chmod 444 /app/tally.jar
USER 10001:10001
ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=50.0","-XX:TieredStopAtLevel=1","-XX:+UseSerialGC","-jar","/app/tally.jar"]
