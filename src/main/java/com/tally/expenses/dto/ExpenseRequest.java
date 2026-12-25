package com.tally.expenses.dto;

import com.tally.expenses.enums.ExpenseCategory;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public record ExpenseRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 500) String description,
        @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
        @NotNull ExpenseCategory category,
        @NotNull LocalDate expenseDate, @Size(max=32) String customCategory) {
    public ExpenseRequest(String title,String description,BigDecimal amount,ExpenseCategory category,LocalDate date){
        this(title,description,amount,category,date,null);
    }
    public ExpenseRequest {
        if (title != null) title = title.strip();
        if (description != null) description = description.strip();
    }
}
