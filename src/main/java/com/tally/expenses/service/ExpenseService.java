package com.tally.expenses.service;

import com.tally.expenses.dto.*;
import com.tally.expenses.entity.User;
import com.tally.expenses.enums.ExpenseCategory;
import java.time.LocalDate;

public interface ExpenseService {
    ExpenseResponse create(User user, ExpenseRequest request);
    ExpenseResponse get(User user, long id);
    ExpenseResponse update(User user, long id, ExpenseRequest request);
    void delete(User user, long id);
    ExpensePage list(User user, ExpenseCategory category, String q, String label, LocalDate startDate, LocalDate endDate,
                     int page, int size);
    SpendingSummary summary(User user, ExpenseCategory category, String q, String label, LocalDate startDate, LocalDate endDate);
}
