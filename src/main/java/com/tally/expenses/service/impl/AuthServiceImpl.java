package com.tally.expenses.service.impl;

import com.tally.expenses.dto.*;
import com.tally.expenses.entity.User;
import com.tally.expenses.exception.DuplicateEmailException;
import com.tally.expenses.exception.InvalidRequestException;
import com.tally.expenses.repository.UserRepository;
import com.tally.expenses.security.JwtService;
import com.tally.expenses.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuthenticationManager authentication;
    private final JwtService tokens;

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        checkPasswordLength(request.password());
        if (users.existsByEmail(request.email())) {
            throw new DuplicateEmailException();
        }
        User user = new User(request.fullName(), request.email(), encoder.encode(request.password()));
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            // Two registrations can both pass the initial check before either commits.
            if (ex.getMostSpecificCause().getMessage().toLowerCase(java.util.Locale.ROOT)
                    .contains("uk_user_email")) {
                throw new DuplicateEmailException();
            }
            throw ex;
        }
        return tokens.issue(user);
    }

    @Override
    public AuthResponse login(LoginRequest request) {
        checkPasswordLength(request.password());
        var credentials = UsernamePasswordAuthenticationToken.unauthenticated(
                request.email(), request.password());
        var verified = authentication.authenticate(credentials);
        return tokens.issue((User) verified.getPrincipal());
    }

    private void checkPasswordLength(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new InvalidRequestException("Password cannot exceed 72 UTF-8 bytes.");
        }
    }
}
