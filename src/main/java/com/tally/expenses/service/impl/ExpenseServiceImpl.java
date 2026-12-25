package com.tally.expenses.service.impl;

import com.tally.expenses.dto.*;
import com.tally.expenses.entity.Expense;
import com.tally.expenses.entity.User;
import com.tally.expenses.enums.ExpenseCategory;
import com.tally.expenses.exception.InvalidRequestException;
import com.tally.expenses.exception.ResourceNotFoundException;
import com.tally.expenses.mapper.ExpenseMapper;
import com.tally.expenses.repository.ExpenseRepository;
import com.tally.expenses.service.ExpenseService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ExpenseServiceImpl implements ExpenseService {
    private final ExpenseRepository repository;
    private final ExpenseMapper mapper;

    @Override
    @Transactional
    public ExpenseResponse create(User user, ExpenseRequest request) {
        Expense expense = new Expense(user);
        if (request.customCategory()!=null && (request.category()!=ExpenseCategory.OTHER || repository.labelCount(user.getId(),request.customCategory())!=1))
            throw new InvalidRequestException("Unknown custom category.");
        mapper.apply(request, expense);
        return mapper.toResponse(repository.save(expense));
    }

    @Override
    public ExpenseResponse get(User user, long id) {
        return mapper.toResponse(ownedExpense(user, id));
    }

    @Override
    @Transactional
    public ExpenseResponse update(User user, long id, ExpenseRequest request) {
        Expense expense = ownedExpense(user, id);
        if (request.customCategory()!=null && (request.category()!=ExpenseCategory.OTHER || repository.labelCount(user.getId(),request.customCategory())!=1))
            throw new InvalidRequestException("Unknown custom category.");
        mapper.apply(request, expense);
        // Hibernate flushes the managed entity on transaction commit.
        return mapper.toResponse(expense);
    }

    @Override
    @Transactional
    public void delete(User user, long id) {
        repository.delete(ownedExpense(user, id));
    }

    @Override
    public ExpensePage list(User user, ExpenseCategory category, String q, String label, LocalDate startDate, LocalDate endDate,
                            int page, int size) {
        validateDates(startDate, endDate);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
            throw new InvalidRequestException("Use a nonnegative page and a size between 1 and 100.");
        }
        return ExpensePage.from(repository.search(user.getId(), category, q, label, startDate, endDate,
                PageRequest.of(page, size)).map(mapper::toResponse));
    }

    @Override
    public SpendingSummary summary(User user, ExpenseCategory category, String q, String label, LocalDate startDate, LocalDate endDate) {
        validateDates(startDate, endDate);
        return SpendingSummary.from(repository.summarize(user.getId(), category, q, label, startDate, endDate));
    }

    private Expense ownedExpense(User user, long id) {
        return repository.findByIdAndUserId(id, user.getId()).orElseThrow(ResourceNotFoundException::new);
    }

    private void validateDates(LocalDate startDate, LocalDate endDate) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new InvalidRequestException("Start date must be on or before end date.");
        }
    }
}
