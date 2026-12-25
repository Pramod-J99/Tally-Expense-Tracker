package com.tally.expenses.repository;

import com.tally.expenses.dto.CategoryTotal;
import com.tally.expenses.entity.Expense;
import com.tally.expenses.enums.ExpenseCategory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

// Deliberately expose no unscoped findById, findAll, or deleteById.
public interface ExpenseRepository extends Repository<Expense, Long> {
    @Query(value="select count(*) from labels where user_id=:owner and label=:label",nativeQuery=true)
    int labelCount(Long owner,String label);
    Expense save(Expense expense);
    void delete(Expense expense);
    Optional<Expense> findByIdAndUserId(Long id, Long userId);

    String FILTER = """
            from Expense e
            where e.user.id = :userId
              and e.category = coalesce(:category, e.category)
              and (coalesce(cast(:category as string),'') = '' or e.customCategory is null)
              and (:label = '' or e.customCategory = :label)
              and (:q = '' or locate(lower(:q), lower(e.title)) > 0)
              and e.expenseDate >= coalesce(:startDate, e.expenseDate)
              and e.expenseDate <= coalesce(:endDate, e.expenseDate)
            """;

    @Query("select e " + FILTER + "order by e.expenseDate desc, e.id desc")
    Page<Expense> search(Long userId, ExpenseCategory category, String q, String label, LocalDate startDate,
                         LocalDate endDate, Pageable pageable);

    @Query("select new com.tally.expenses.dto.CategoryTotal(e.category, sum(e.amount), count(e), e.customCategory) "
            + FILTER + "group by e.category, e.customCategory order by sum(e.amount) desc, e.category")
    List<CategoryTotal> summarize(Long userId, ExpenseCategory category, String q, String label, LocalDate startDate, LocalDate endDate);
}
