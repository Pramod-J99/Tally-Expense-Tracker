package com.tally.expenses.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mail.MailSendException;
import org.springframework.mock.env.MockEnvironment;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.concurrent.ConcurrentLinkedQueue;

import static org.junit.jupiter.api.Assertions.*;

class ResetMailerTest {
    private final ObjectMapper json = new ObjectMapper();
    private final MockEnvironment env = new MockEnvironment()
            .withProperty("BREVO_API_KEY", "test-only")
            .withProperty("MAIL_FROM", "support@example.org");
    private record Delivery(String method, String path, String key, String type, JsonNode body) {}
    private final ConcurrentLinkedQueue<Delivery> requests = new ConcurrentLinkedQueue<>();
    private HttpServer server;
    private URI endpoint;
    private volatile int status = 201;

    @BeforeEach
    void startProvider() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        endpoint = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v3/smtp/email");
        server.createContext("/", exchange -> {
            try (exchange) {
                var headers = exchange.getRequestHeaders();
                requests.add(new Delivery(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                        headers.getFirst("api-key"), headers.getFirst("Content-Type"),
                        json.readTree(exchange.getRequestBody())));
                if (status == 307) exchange.getResponseHeaders().add("Location", "/untrusted");
                exchange.sendResponseHeaders(status, -1);
            }
        });
        server.start();
    }

    @AfterEach
    void closeProvider() {
        server.stop(0);
    }

    @Test
    void postsSeparateBrandedMessagesAndUsesBrevoEvenIfSmtpIsConfigured() {
        env.withProperty("MAIL_HOST", "127.0.0.1");
        var mailer = new ResetMailer(env, json, endpoint);
        assertTrue(mailer.ready());
        mailer.send("first@example.org", "001234");
        mailer.send("second@example.org", "987654");
        assertEquals(2, requests.size());
        var first = requests.remove();
        assertEquals("POST", first.method());
        assertEquals("/v3/smtp/email", first.path());
        assertEquals("test-only", first.key());
        assertEquals("application/json", first.type());
        var body = first.body();
        assertEquals("support@example.org", body.at("/sender/email").asText());
        assertEquals("Tally Support", body.at("/sender/name").asText());
        assertEquals(1, body.path("to").size());
        assertEquals("first@example.org", body.at("/to/0/email").asText());
        assertTrue(body.path("htmlContent").asText().contains("001234"));
        assertTrue(body.path("textContent").asText().contains("001234"));
        assertFalse(body.toString().contains("test-only"));
        var second = requests.remove().body();
        assertEquals("second@example.org", second.at("/to/0/email").asText());
        assertTrue(second.path("htmlContent").asText().contains("987654"));
        assertFalse(second.toString().contains("001234"));
        assertFalse(second.toString().contains("first@example.org"));
    }

    @ParameterizedTest
    @ValueSource(ints = {307, 400, 401, 403, 429, 503})
    void rejectsProviderErrorsWithoutRedirectsOrRetries(int response) {
        status = response;
        var mailer = new ResetMailer(env, json, endpoint);
        var error = assertThrows(MailSendException.class, () -> mailer.send("test@example.org", "123456"));
        assertEquals(1, requests.size());
        assertFalse(error.getMessage().contains("test-only"));
        assertFalse(error.getMessage().contains("123456"));
    }

    @Test
    void requiresAnExplicitSenderForBrevo() {
        env.withProperty("MAIL_FROM", " ").withProperty("MAIL_USER", "other@example.org");
        var mailer = new ResetMailer(env, json, endpoint);
        assertFalse(mailer.ready());
        assertThrows(MailSendException.class, () -> mailer.send("test@example.org", "123456"));
        assertTrue(requests.isEmpty());
    }

    @Test
    void permitsLegacySmtpWithoutAnApiKey() {
        var local = new MockEnvironment().withProperty("MAIL_USER", "sender@example.org");
        assertFalse(new ResetMailer(local, json).ready());
        local.withProperty("MAIL_HOST", "smtp.gmail.com");
        assertTrue(new ResetMailer(local, json).ready());
    }
}
