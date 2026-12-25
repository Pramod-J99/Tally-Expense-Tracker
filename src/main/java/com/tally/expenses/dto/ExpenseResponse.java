package com.tally.expenses.dto;

import com.tally.expenses.enums.ExpenseCategory;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record ExpenseResponse(Long id, String title, String description, BigDecimal amount,
                              ExpenseCategory category, LocalDate expenseDate, Instant createdAt, String customCategory) {}
