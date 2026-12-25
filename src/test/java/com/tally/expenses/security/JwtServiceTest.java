package com.tally.expenses.security;

import com.tally.expenses.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.jwt.JwtException;

import java.time.Duration;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtServiceTest {
    private final MockEnvironment env = new MockEnvironment();
    private final Duration ttl = Duration.ofHours(1);

    @Test
    void productionRejectsEmptyOrShortSecrets() {
        env.setActiveProfiles("prod");
        for (String value : new String[]{"", "too-short", " ".repeat(32)}) {
            assertThatThrownBy(() -> new JwtService(value, ttl, env))
                    .isInstanceOf(IllegalStateException.class).hasMessageContaining("JWT_SECRET");
        }
    }

    @Test
    void localKeysAreEphemeralAndTokensIdentifyTheAccount() {
        var first = new JwtService("", ttl, env);
        var second = new JwtService("", ttl, env);
        User principal = mock(User.class);
        when(principal.getId()).thenReturn(42L);
        var auth = first.issue(principal);
        assertThat(first.userId(auth.token())).isEqualTo(42L);
        assertThatThrownBy(() -> second.userId(auth.token())).isInstanceOf(JwtException.class);
    }
}
