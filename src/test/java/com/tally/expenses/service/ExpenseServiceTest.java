package com.tally.expenses.service;

import com.tally.expenses.dto.CategoryTotal;
import com.tally.expenses.dto.ExpenseRequest;
import com.tally.expenses.entity.Expense;
import com.tally.expenses.entity.User;
import com.tally.expenses.exception.InvalidRequestException;
import com.tally.expenses.exception.ResourceNotFoundException;
import com.tally.expenses.mapper.ExpenseMapper;
import com.tally.expenses.repository.ExpenseRepository;
import com.tally.expenses.service.impl.ExpenseServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static com.tally.expenses.enums.ExpenseCategory.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ExpenseServiceTest {
    @Mock ExpenseRepository repository;
    @Mock User user;
    private ExpenseService service;
    private final LocalDate day = LocalDate.of(2025, 7, 10);
    private final ExpenseRequest request = new ExpenseRequest("Lunch", "Soup", new BigDecimal("12.30"), FOOD, day);

    @BeforeEach
    void setUp() {
        service = new ExpenseServiceImpl(repository, new ExpenseMapper());
    }

    @Test
    void createAttachesPrincipalAndPreservesCents() {
        when(repository.save(any())).thenAnswer(call -> {
            Expense expense = call.getArgument(0);
            assertThat(expense.getUser()).isSameAs(user);
            return expense;
        });
        var response = service.create(user, request);
        assertThat(response.amount()).isEqualTo("12.30");
        assertThat(response.title()).isEqualTo("Lunch");
        assertThat(response.createdAt()).isNotNull();
    }

    @Test
    void readsOwnedExpense() {
        Expense expense = ownedExpense();
        expense.setTitle("Book");
        assertThat(service.get(user, 5L).title()).isEqualTo("Book");
    }

    @Test
    void updatePreservesOwnerAndCreationTime() {
        Expense expense = ownedExpense();
        var created = expense.getCreatedAt();
        var result = service.update(user, 5L, request);
        assertThat(result.category()).isEqualTo(FOOD);
        assertThat(result.createdAt()).isEqualTo(created);
        assertThat(expense.getUser()).isSameAs(user);
        assertThat(expense.getDescription()).isEqualTo("Soup");
    }

    @Test
    void deletesOnlyTheMatchedEntity() {
        Expense expense = ownedExpense();
        service.delete(user, 5L);
        verify(repository).delete(expense);
    }

    @Test
    void absentOrForeignExpenseCannotBeReadEditedOrDeleted() {
        when(user.getId()).thenReturn(9L);
        when(repository.findByIdAndUserId(5L, 9L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(user, 5L)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.update(user, 5L, request)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.delete(user, 5L)).isInstanceOf(ResourceNotFoundException.class);
        verify(repository, times(3)).findByIdAndUserId(5L, 9L);
        verifyNoMoreInteractions(repository);
    }

    @Test
    void forwardsFiltersAndPageMetadata() {
        when(user.getId()).thenReturn(9L);
        var page = PageRequest.of(2, 5);
        when(repository.search(9L, FOOD, "", "", day, day, page))
                .thenReturn(new PageImpl<>(List.of(new Expense(user)), page, 11));
        var result = service.list(user, FOOD, "", "", day, day, 2, 5);
        assertThat(result.content()).hasSize(1);
        assertThat(result.page()).isEqualTo(2);
        assertThat(result.totalPages()).isEqualTo(3);
        assertThat(result.totalElements()).isEqualTo(11);
    }

    @Test
    void totalsUseDecimalArithmeticAndAllGroups() {
        when(user.getId()).thenReturn(9L);
        when(repository.summarize(9L, null, "", "", day, null)).thenReturn(List.of(
                new CategoryTotal(FOOD, new BigDecimal("0.20"), 2, null),
                new CategoryTotal(OTHER, new BigDecimal("0.10"), 1, null)));
        var summary = service.summary(user, null, "", "", day, null);
        assertThat(summary.total()).isEqualTo("0.30");
        assertThat(summary.count()).isEqualTo(3);
    }

    @Test
    void rejectsInvalidDatesAndPageBoundsBeforeQuerying() {
        assertThatThrownBy(() -> service.summary(user, null, "", "", day.plusDays(1), day))
                .isInstanceOf(InvalidRequestException.class);
        for (int size : new int[]{0, 101}) {
            assertThatThrownBy(() -> service.list(user, null, "", "", null, null, 0, size))
                    .isInstanceOf(InvalidRequestException.class);
        }
        assertThatThrownBy(() -> service.list(user, null, "", "", null, null, -1, 10))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(repository);
    }

    private Expense ownedExpense() {
        when(user.getId()).thenReturn(9L);
        var expense = new Expense(user);
        when(repository.findByIdAndUserId(5L, 9L)).thenReturn(Optional.of(expense));
        return expense;
    }
}
