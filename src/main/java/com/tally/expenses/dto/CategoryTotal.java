package com.tally.expenses.dto;

import com.tally.expenses.enums.ExpenseCategory;
import java.math.BigDecimal;

public record CategoryTotal(ExpenseCategory category, BigDecimal amount, long count, String customCategory) {}
