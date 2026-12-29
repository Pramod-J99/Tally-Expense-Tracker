package com.tally.expenses.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.JWKSet;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:google;MODE=PostgreSQL;DB_CLOSE_DELAY=-1}",
        "spring.datasource.username=${TEST_DB_USERNAME:sa}",
        "spring.datasource.password=${TEST_DB_PASSWORD:}",
        "TALLY_AI_KEY=", "app.jwt.secret="
})
@AutoConfigureMockMvc
class GoogleSignInTest {
    private static final String CLIENT = "123-test.apps.googleusercontent.com";
    private static final String PATH = "/api/auth/google";
    private static final String ISS = "https://accounts.google.com";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RSAKey key;

    @TestConfiguration
    static class Keys {
        @Bean RSAKey testKey() throws Exception {
            return new RSAKeyGenerator(2048).keyID("fixture").generate();
        }

        @Bean @Primary GoogleIdentity testGoogle(RSAKey key) throws Exception {
            return new GoogleIdentity(CLIENT, NimbusJwtDecoder.withPublicKey(key.toRSAPublicKey()).build());
        }
    }

    String challenge() throws Exception {
        String body = mvc.perform(get(PATH)).andExpect(status().isOk())
                .andExpect(jsonPath("$.clientId").value(CLIENT))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("nonce").asText();
    }

    String signed(String sub, String email, Map<String, Object> overrides) throws Exception {
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(ISS).subject(sub).audience(List.of(CLIENT))
                .issuedAt(now.minusSeconds(120)).expiresAt(now.plusSeconds(3600))
                .claim("email", email).claim("email_verified", true).claim("name", "Test Google")
                .claim("nonce", challenge()).claims(c -> c.putAll(overrides)).build();
        var encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(key)));
        return encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
    }

    org.springframework.test.web.servlet.ResultActions google(String token, String password) throws Exception {
        var body = json.createObjectNode().put("credential", token);
        if (password != null) body.put("password", password);
        return mvc.perform(post(PATH).contentType(APPLICATION_JSON).content(body.toString()));
    }

    @Test void signupRepeatAndRejectReplayOrChangedIdentity() throws Exception {
        String sub = UUID.randomUUID().toString(), email = sub + "@gmail.com";
        String token = signed(sub, email, Map.of());
        var body = google(token, null).andExpect(status().isOk()).andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.googleSubject").doesNotExist()).andReturn().getResponse().getContentAsString();
        var data = json.readTree(body);
        mvc.perform(get("/api/expenses").header("Authorization", "Bearer "+data.get("token").asText()))
                .andExpect(status().isOk());
        google(token, null).andExpect(status().isUnauthorized());
        google(signed(sub, email, Map.of()), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(data.at("/user/id").asInt()));
        google(signed(sub, "different@gmail.com", Map.of()),null).andExpect(status().isUnauthorized());
        google(signed("other",email, Map.of()),null).andExpect(status().isUnauthorized());
    }

    @Test void existingAccountNeedsPasswordAndKeepsItsExpenses() throws Exception {
        String sub = UUID.randomUUID().toString(), email = sub+"@example.org";
        var input = Map.of("fullName","Existing User","email",email,"password","test passphrase");
        String registered = mvc.perform(post("/api/auth/register").contentType(APPLICATION_JSON)
                .content(json.writeValueAsBytes(input))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        mvc.perform(post("/api/expenses").header("Authorization","Bearer "+json.readTree(registered).get("token").asText())
                .contentType(APPLICATION_JSON).content("""
                {"title":"Tea","category":"FOOD","expenseDate":"2025-01-01","amount":4}
                """)).andExpect(status().isCreated());
        String token = signed(sub, email, Map.of("hd","example.org"));
        google(token, null).andExpect(status().isConflict());
        google(token, "incorrect").andExpect(status().isUnauthorized());
        String linked = google(token, "test passphrase").andExpect(status().isOk())
                .andExpect(jsonPath("$.user.fullName").value("Existing User")).andReturn().getResponse().getContentAsString();
        mvc.perform(get("/api/expenses").header("Authorization","Bearer "+json.readTree(linked).get("token").asText()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].title").value("Tea"));
        google(signed(sub,email,Map.of("hd","example.org")),null).andExpect(status().isOk());
        google(signed("someone-else",email,Map.of("hd","example.org")),"test passphrase")
                .andExpect(status().isUnauthorized());
    }

    @Test void rejectsWrongClaimsAndBadInput() throws Exception {
        for (var override : List.<Map<String,Object>>of(Map.of("aud", List.of("other")), Map.of("azp","other"),
                Map.of("iss","https://example.org"), Map.of("email_verified", false), Map.of("nonce","unknown"),
                Map.of("exp",Instant.now().minusSeconds(90)),Map.of("email","unmanaged@example.org"))) {
            google(signed("test","test@gmail.com",override),null).andExpect(status().isUnauthorized());
        }
        google("invalid",null).andExpect(status().isUnauthorized());
        google("",null).andExpect(status().isBadRequest());
    }

    @Test void disabledDoesNotContactGoogle() {
        var google = new GoogleIdentity("", t -> {throw new AssertionError();});
        assertEquals("",google.options().clientId());
        assertThrows(BadJwtException.class, () -> google.verify("no credential"));
    }
}
