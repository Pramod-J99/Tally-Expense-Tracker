package com.tally.expenses.dto;

import java.time.Instant;

public record AuthResponse(String token, Instant expiresAt, UserResponse user) {}
