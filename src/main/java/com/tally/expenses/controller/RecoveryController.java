package com.tally.expenses.controller;

import com.tally.expenses.dto.ApiError;
import com.tally.expenses.service.ResetMailer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Locale;

@Slf4j
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Transactional
public class RecoveryController {
    private final JdbcTemplate db;
    private final ResetMailer mail;
    private final PasswordEncoder encoder;
    private final SecureRandom random = new SecureRandom();

    public record Address(@NotBlank @Email @Size(max=254) String email) {}
    public record Reset(@NotBlank @Email @Size(max=254) String email,
                        @NotNull @Pattern(regexp="[0-9]{6}") String code,
                        @NotBlank @Size(min=8,max=72) String password) {}

    private Long lock(String email) {
        return db.queryForList("select id from app_users where email=? for update",Long.class,
                email.strip().toLowerCase(Locale.ROOT)).stream().findFirst().orElse(null);
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> request(@Valid @RequestBody Address address) {
        if (!mail.ready())
            return ResponseEntity.status(503).body(new ApiError(503,"Password reset is temporarily unavailable. Please try again later."));
        Long id = lock(address.email());
        long now = Instant.now().getEpochSecond();
        if (id!=null && db.queryForObject("select count(*) from resets where user_id=? and issued>?",
                Integer.class,id,now-60)==0) {
            String code = String.format(Locale.ROOT,"%06d",random.nextInt(1000000));
            db.update("delete from resets where user_id=?",id);
            db.update("insert into resets values(?,?,?,0)",id,encoder.encode(code),now);
            try {
                mail.send(address.email().strip().toLowerCase(Locale.ROOT),code);
            } catch (MailException ex) {
                db.update("delete from resets where user_id=?",id);
                // Keep the same public response for registered and unknown addresses.
                log.warn("Reset email delivery failed. The pending code was discarded.");
            }
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> reset(@Valid @RequestBody Reset input) {
        if (input.password().getBytes(StandardCharsets.UTF_8).length>72)
            return ResponseEntity.badRequest().body(new ApiError(400,"Password exceeds 72 UTF-8 bytes."));
        Long id = lock(input.email());
        if (id!=null) {
            var hashes = db.queryForList("""
                    select hash from resets where user_id=? and attempts<5 and issued>?
                    """,String.class,id,Instant.now().getEpochSecond()-600);
            if (!hashes.isEmpty()) {
                if (encoder.matches(input.code(),hashes.get(0))) {
                    db.update("update app_users set password=?, token_version=token_version+1 where id=?",
                            encoder.encode(input.password()),id);
                    db.update("delete from resets where user_id=?",id);
                    return ResponseEntity.noContent().build();
                }
                // Return normally so the failed attempt is committed.
                db.update("update resets set attempts=attempts+1 where user_id=?",id);
            }
        }
        return ResponseEntity.badRequest().body(new ApiError(400,"Invalid or expired code. Request a new one after 60 seconds."));
    }
}
