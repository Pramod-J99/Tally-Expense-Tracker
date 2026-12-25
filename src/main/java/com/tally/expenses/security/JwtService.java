package com.tally.expenses.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.tally.expenses.dto.AuthResponse;
import com.tally.expenses.dto.UserResponse;
import com.tally.expenses.entity.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class JwtService {
    private static final String ISSUER = "tally";
    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final Duration ttl;

    public JwtService(@Value("${app.jwt.secret}") String secret,
                      @Value("${app.jwt.ttl}") Duration ttl, Environment environment) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secret.isBlank() && !environment.acceptsProfiles(Profiles.of("prod"))) {
            // Fresh local signing key. No shared demo secret in source control.
            bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
        } else if (secret.isBlank() || bytes.length < 32) {
            throw new IllegalStateException("Set JWT_SECRET to at least 32 random bytes.");
        }
        if (ttl.compareTo(Duration.ofSeconds(1)) < 0) {
            throw new IllegalStateException("JWT_TTL must be at least one second.");
        }
        this.ttl = ttl;
        var key = new SecretKeySpec(bytes, "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        var verifier = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        verifier.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtIssuerValidator(ISSUER), new JwtTimestampValidator(Duration.ZERO)));
        decoder = verifier;
    }

    public AuthResponse issue(User user) {
        Instant now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        Instant expiresAt = now.plus(ttl);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER).subject(user.getId().toString()).id(UUID.randomUUID().toString())
                .claim("version",user.getTokenVersion()).issuedAt(now).expiresAt(expiresAt).build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String token = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new AuthResponse(token, expiresAt, UserResponse.from(user));
    }

    public record Identity(long id,int version) {}
    public long userId(String token){return identity(token).id();}
    public Identity identity(String token) {
        Jwt jwt = decoder.decode(token);
        if (jwt.getExpiresAt() == null || jwt.getSubject() == null) {
            throw new BadJwtException("Missing required claim");
        }
        Number version=jwt.getClaim("version");
        return new Identity(Long.parseLong(jwt.getSubject()),version==null?0:version.intValue());
    }
}
