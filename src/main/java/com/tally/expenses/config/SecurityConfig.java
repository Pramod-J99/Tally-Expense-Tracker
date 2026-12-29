package com.tally.expenses.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tally.expenses.dto.ApiError;
import com.tally.expenses.repository.UserRepository;
import com.tally.expenses.security.JwtAuthenticationFilter;
import com.tally.expenses.security.JwtService;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.security.web.header.writers.ContentSecurityPolicyHeaderWriter;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.io.IOException;

@Configuration
public class SecurityConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    AuthenticationManager authenticationManager(UserRepository users, PasswordEncoder encoder) {
        var provider = new DaoAuthenticationProvider(email -> users.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Unknown account")));
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtService tokens, UserRepository users,
                                             ObjectMapper json) throws Exception {
        // Authentication uses an explicit bearer header, never a cookie.
        return http.csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> h.addHeaderWriter((req, res) -> {
                    boolean login = req.getServletPath().equals("/") || req.getServletPath().equals("/index.html");
                    String google = " https://accounts.google.com/gsi/";
                    String policy = "default-src 'self'; script-src 'self'" + (login ? google + "client" : "")
                            + "; style-src 'self' 'unsafe-inline'" + (login ? google + "style" : "")
                            + "; img-src 'self' data:; object-src 'none'; base-uri 'none'; "
                            + "frame-ancestors 'none'; form-action 'self';"
                            + (login ? " frame-src 'self'" + google + "; connect-src 'self'" + google + ";" : "");
                    new ContentSecurityPolicyHeaderWriter(policy).writeHeaders(req, res);
                }))
                .authorizeHttpRequests(a -> a
                        .dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.FORWARD).permitAll()
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/", "/index.html", "/dashboard.html",
                                "/style.css", "/app.js", "/startup.js", "/assets/**", "/webjars/bootstrap/**",
                                "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs", "/v3/api-docs/**",
                                "/v3/api-docs.yaml", "/actuator/health").permitAll()
                        .requestMatchers("/api/finance/**", "/api/expenses", "/api/expenses/**").hasRole("USER")
                        .anyRequest().denyAll())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> {
                            res.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
                            writeError(res, json, 401, "Please sign in. Your token is missing or invalid.");
                        })
                        .accessDeniedHandler((req, res, ex) -> writeError(res, json, 403, "Access denied.")))
                .addFilterBefore(new JwtAuthenticationFilter(tokens, users),
                        UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    private void writeError(HttpServletResponse response, ObjectMapper json, int status, String message)
            throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        json.writeValue(response.getOutputStream(), new ApiError(status, message));
    }
}
