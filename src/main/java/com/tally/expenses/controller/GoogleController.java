package com.tally.expenses.controller;

import com.tally.expenses.dto.ApiError;
import com.tally.expenses.security.GoogleIdentity;
import com.tally.expenses.service.GoogleAccounts;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth/google")
@RequiredArgsConstructor
public class GoogleController {
    private final GoogleIdentity google;
    private final GoogleAccounts accounts;

    public record Request(@NotBlank @Size(max = 8192) String credential, @Size(max = 72) String password) {}

    @GetMapping
    public ResponseEntity<GoogleIdentity.Options> options() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(google.options());
    }

    @PostMapping
    public ResponseEntity<?> signIn(@Valid @RequestBody Request input) {
        try {
            // Verify the Google signature before opening a database transaction.
            var identity = google.verify(input.credential());
            try {
                return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                        .body(accounts.signIn(identity, input.password()));
            } catch (GoogleAccounts.LinkRequired ex) {
                return ResponseEntity.status(409).body(new ApiError(409,
                        "You already use Tally with " + identity.email() + ". Enter your password to link Google and keep your data."));
            }
        } catch (JwtException | AuthenticationException | DataIntegrityViolationException ex) {
            return ResponseEntity.status(401).body(new ApiError(401,
                    "Google sign-in failed. Refresh and try a verified Gmail or Workspace account, or use email."));
        }
    }
}
