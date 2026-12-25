package com.tally.expenses.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component
public class ResetMailer {
    private static final Logger log = LoggerFactory.getLogger(ResetMailer.class);
    private static final String SUBJECT = "Reset your Tally password";
    private static final URI BREVO = URI.create("https://api.brevo.com/v3/smtp/email");
    private final JavaMailSenderImpl smtp = new JavaMailSenderImpl();
    private final String from;
    private final String apiKey;
    private final URI endpoint;
    private final HttpClient http;
    private final ObjectMapper json;

    @Autowired
    public ResetMailer(Environment env, ObjectMapper json) {
        this(env, json, BREVO);
    }

    // Only tests supply a loopback endpoint. Production never accepts a URL from a request or setting.
    ResetMailer(Environment env, ObjectMapper json, URI endpoint) {
        this.json = json;
        this.endpoint = endpoint;
        apiKey = env.getProperty("BREVO_API_KEY", "").strip();
        String address = env.getProperty("MAIL_FROM", "").strip();
        if (!apiKey.isEmpty()) {
            from = address;
            http = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(5))
                    .followRedirects(HttpClient.Redirect.NEVER)
                    .build();
            if (from.isEmpty()) log.warn("Password recovery disabled. Set MAIL_FROM to a verified Brevo sender.");
            return;
        }

        http = null;
        smtp.setHost(env.getProperty("MAIL_HOST", ""));
        smtp.setPort(env.getProperty("MAIL_PORT", Integer.class, 587));
        smtp.setUsername(env.getProperty("MAIL_USER", ""));
        smtp.setPassword(env.getProperty("MAIL_PASSWORD", ""));
        from = address.isEmpty() ? smtp.getUsername() : address;
        var options = smtp.getJavaMailProperties();
        options.setProperty("mail.smtp.auth", Boolean.toString(!smtp.getUsername().isBlank()));
        boolean local = "127.0.0.1".equals(smtp.getHost()) && smtp.getUsername().isBlank();
        options.setProperty("mail.smtp.starttls.enable", Boolean.toString(!local));
        options.setProperty("mail.smtp.starttls.required", Boolean.toString(!local));
        options.setProperty("mail.smtp.ssl.checkserveridentity", "true");
        for (String key : new String[]{"timeout", "connectiontimeout", "writetimeout"})
            options.setProperty("mail.smtp." + key, "10000");
    }

    public boolean ready() {
        return !from.isBlank() && (http != null || !smtp.getHost().isBlank());
    }

    public void send(String email, String otp) {
        if (!ready()) throw new MailSendException("Password recovery is not configured.");
        if (!otp.matches("[0-9]{6}")) throw new MailSendException("Invalid code format.");
        String text = "Your Tally code is " + otp + ". It expires in 10 minutes. Never share this code. "
                + "If you didn't request a reset, ignore this email.";
        if (http != null) {
            sendWithBrevo(email, otp, text);
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject(SUBJECT);
        message.setText(text);
        smtp.send(message);
    }

    private void sendWithBrevo(String email, String otp, String text) {
        var payload = Map.of(
                "sender", Map.of("name", "Tally Support", "email", from),
                "to", List.of(Map.of("email", email)),
                "subject", SUBJECT,
                "textContent", text,
                "htmlContent", html(otp));
        try {
            var request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(10))
                    .header("api-key", apiKey)
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload)))
                    .build();
            // Do not log headers, recipients, reset codes or provider response bodies.
            int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status != 201) {
                log.warn("Brevo rejected a reset email (HTTP {}). Check sender, key and quota.", status);
                throw new MailSendException("Email provider rejected the request.");
            }
            log.info("Brevo accepted a password reset email.");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new MailSendException("Email request interrupted.");
        } catch (IOException | IllegalArgumentException ex) {
            log.warn("Brevo request failed ({}).", ex.getClass().getSimpleName());
            throw new MailSendException("Email request failed.");
        }
    }

    private static String html(String otp) {
        return """
                <!doctype html>
                <html lang="en"><body style="background:#eff5f1;margin:0;padding:24px 12px;font:16px/1.55 Arial,sans-serif;color:#172e27">
                  <div style="background:white;border:1px solid #dde9e1;border-radius:16px;margin:auto;max-width:460px;padding:28px">
                    <div style="color:#106b50;font-size:25px;font-weight:bold">Tally</div>
                    <h1 style="font-size:22px;margin:22px 0 8px">Reset your password</h1>
                    <p>Enter this code in Tally within <strong>10 minutes</strong>.</p>
                    <div style="padding:16px 0;border-radius:10px;background:#e6f4ed;text-align:center;color:#07573f;font:bold 32px monospace;letter-spacing:5px">%s</div>
                    <p>Never share this code. Tally Support will never ask for it.</p>
                    <p style="font-size:14px;color:#51655d">If you didn’t request a reset, ignore this email. Your password hasn’t changed.</p>
                  </div>
                </body></html>
                """.formatted(otp);
    }
}
