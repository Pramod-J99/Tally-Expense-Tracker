package com.tally.expenses.security;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Component
public class GoogleIdentity {
    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");
    private final String clientId;
    private final JwtDecoder decoder;
    // A bounded, single-instance, one-use challenge store. No Google credentials are retained.
    private final LinkedHashMap<String, Instant> challenges = new LinkedHashMap<>();

    @Autowired
    public GoogleIdentity(@Value("${GOOGLE_CLIENT_ID:}") String id) {
        this(id, googleDecoder());
    }

    GoogleIdentity(String id, JwtDecoder decoder) {
        this.clientId = id.strip().matches("[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com") ? id.strip() : "";
        this.decoder = decoder;
    }

    private static JwtDecoder googleDecoder() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);
        // Nimbus defaults to RS256 and caches Google's public signing keys.
        return NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs")
                .restOperations(new RestTemplate(factory)).build();
    }

    public record Options(String clientId, String nonce) {}
    public record Account(String subject, String email, String name, String nonce) {}

    public synchronized Options options() {
        if (clientId.isEmpty()) return new Options("", "");
        if (challenges.size() >= 4096) challenges.remove(challenges.keySet().iterator().next());
        String nonce = UUID.randomUUID().toString();
        challenges.put(nonce, Instant.now().plusSeconds(1800));
        return new Options(clientId, nonce);
    }

    public Account verify(String credential) {
        if (clientId.isEmpty()) throw invalid();
        Jwt jwt = decoder.decode(credential);
        Instant now = Instant.now();
        String sub = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        String issuer = jwt.getClaimAsString("iss");
        String nonce = jwt.getClaimAsString("nonce");
        String party = jwt.getClaimAsString("azp");
        if (issuer == null || !ISSUERS.contains(issuer) || jwt.getAudience() == null
                || !jwt.getAudience().equals(java.util.List.of(clientId))
                || (party != null && !clientId.equals(party))
                || jwt.getExpiresAt() == null || !jwt.getExpiresAt().isAfter(now)
                || jwt.getIssuedAt() == null || jwt.getIssuedAt().isAfter(now.plusSeconds(60))
                || !Boolean.TRUE.equals(jwt.getClaims().get("email_verified"))
                || sub == null || sub.isBlank() || sub.length() > 255
                || email == null || email.length() > 254 || !email.matches("[^@\\s]+@[^@\\s]+")
                || !pending(nonce)) throw invalid();
        email = email.toLowerCase(Locale.ROOT);
        // Google cannot prove continued ownership of a third-party mailbox.
        String domain = jwt.getClaimAsString("hd");
        if (!email.endsWith("@gmail.com") && (domain == null || domain.isBlank())) throw invalid();
        String name = jwt.getClaimAsString("name");
        if (name == null || name.isBlank() || name.length() > 100) name = "Tally user";
        return new Account(sub, email, name.strip(), nonce);
    }

    private synchronized boolean pending(String nonce) {
        return challenges.getOrDefault(nonce, Instant.EPOCH).isAfter(Instant.now());
    }

    public synchronized void consume(String nonce) {
        if (!pending(nonce)) throw invalid();
        challenges.remove(nonce);
    }

    private static BadJwtException invalid() {
        return new BadJwtException("Google sign-in failed");
    }
}
