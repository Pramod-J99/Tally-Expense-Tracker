package com.tally.expenses.dto;

import com.tally.expenses.entity.User;
import com.tally.expenses.enums.Role;

public record UserResponse(Long id, String fullName, String email, Role role) {
    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getFullName(), user.getEmail(), user.getRole());
    }
}
