package com.tally.expenses.mapper;

import com.tally.expenses.dto.ExpenseRequest;
import com.tally.expenses.dto.ExpenseResponse;
import com.tally.expenses.entity.Expense;
import org.springframework.stereotype.Component;

@Component
public class ExpenseMapper {
    public void apply(ExpenseRequest request, Expense expense) {
        expense.setTitle(request.title());
        expense.setCustomCategory(request.customCategory());
        expense.setDescription(request.description());
        expense.setAmount(request.amount());
        expense.setCategory(request.category());
        expense.setExpenseDate(request.expenseDate());
    }

    public ExpenseResponse toResponse(Expense expense) {
        return new ExpenseResponse(expense.getId(), expense.getTitle(), expense.getDescription(),
                expense.getAmount(), expense.getCategory(), expense.getExpenseDate(), expense.getCreatedAt(), expense.getCustomCategory());
    }
}
