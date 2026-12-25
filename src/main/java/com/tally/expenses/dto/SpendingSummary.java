package com.tally.expenses.dto;

import java.math.BigDecimal;
import java.util.List;

public record SpendingSummary(BigDecimal total, long count, List<CategoryTotal> categories) {
    public static SpendingSummary from(List<CategoryTotal> categories) {
        BigDecimal total = categories.stream().map(CategoryTotal::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long count = categories.stream().mapToLong(CategoryTotal::count).sum();
        return new SpendingSummary(total, count, categories);
    }
}
