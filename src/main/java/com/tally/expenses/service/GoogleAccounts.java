package com.tally.expenses.service;

import com.tally.expenses.dto.AuthResponse;
import com.tally.expenses.entity.User;
import com.tally.expenses.repository.UserRepository;
import com.tally.expenses.security.GoogleIdentity;
import com.tally.expenses.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class GoogleAccounts {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService tokens;
    private final GoogleIdentity google;

    public static class LinkRequired extends RuntimeException {}

    @Transactional
    public AuthResponse signIn(GoogleIdentity.Account identity, String password) {
        User user = users.findByGoogleSubject(identity.subject()).orElse(null);
        if (user != null) {
            if (!user.getEmail().equals(identity.email())) throw new BadCredentialsException("Email changed");
        } else {
            user = users.findForUpdateByEmail(identity.email()).orElse(null);
            if (user == null) {
                // Only a verified password reset can establish a usable local password.
                user = new User(identity.name(), identity.email(), passwords.encode(UUID.randomUUID().toString()));
            } else {
                if (user.getGoogleSubject() != null) throw new BadCredentialsException("Already linked");
                if (password == null) throw new LinkRequired();
                if (password.getBytes(StandardCharsets.UTF_8).length > 72
                        || !passwords.matches(password, user.getPassword())) {
                    throw new BadCredentialsException("Could not link accounts");
                }
            }
            user.linkGoogle(identity.subject());
            users.saveAndFlush(user);
        }
        google.consume(identity.nonce());
        return tokens.issue(user);
    }
}
