package com.tally.expenses.service;

import com.tally.expenses.dto.AuthResponse;
import com.tally.expenses.dto.LoginRequest;
import com.tally.expenses.dto.RegisterRequest;

public interface AuthService {
    AuthResponse register(RegisterRequest request);
    AuthResponse login(LoginRequest request);
}
