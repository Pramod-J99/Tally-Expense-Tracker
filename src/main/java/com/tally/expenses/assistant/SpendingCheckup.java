package com.tally.expenses.assistant;

import com.tally.expenses.entity.User;
import com.tally.expenses.service.RecurringService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/finance/assistant")
@RequiredArgsConstructor
public class SpendingCheckup {
    private final JdbcTemplate db;

    public record Charge(String title, BigDecimal amount, LocalDate date) {}
    public record Driver(String category, BigDecimal week, BigDecimal previous, long count, long priorCount) {
        BigDecimal delta() { return week.subtract(previous); }
    }
    private record Totals(Driver driver, BigDecimal month, BigDecimal budget, BigDecimal reserved) {}
    public record Report(LocalDate asOf, String currency, BigDecimal week, BigDecimal priorWeek,
                         BigDecimal spent, BigDecimal budget, BigDecimal estimate, BigDecimal reserved,
                         List<Charge> outliers, List<Charge> repeats, ReviewedActions.Goal goal, List<Driver> drivers) {}
    @GetMapping("/checkup")
    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Report check(@AuthenticationPrincipal User user) {
        var id = user.getId();
        var today = RecurringService.today();
        var start = today.withDayOfMonth(1);
        var end = start.plusMonths(1);
        // One pass for both weekly periods and the month. Keep a row for an empty account.
        var totals = db.query("""
            select coalesce(e.custom_category,concat(substring(e.category,1,1),lower(substring(e.category,2)))),
                   sum(case when e.expense_date>=? then e.amount else 0 end),
                   sum(case when e.expense_date>=? and e.expense_date<? then e.amount else 0 end),
                   count(case when e.expense_date>=? then 1 end),
                   count(case when e.expense_date>=? and e.expense_date<? then 1 end),
                   sum(case when e.expense_date>=? then e.amount else 0 end),
                   (select amount from budgets where user_id=? and period=?),
                   (select coalesce(sum(amount),0) from entries where user_id=? and category is not null and due<?)
            from app_users u left join expenses e on e.user_id=u.id and e.expense_date between ? and ?
            where u.id=? group by e.category,e.custom_category
            """,(rs,i)->new Totals(new Driver(rs.getString(1),rs.getBigDecimal(2),rs.getBigDecimal(3),
                    rs.getLong(4),rs.getLong(5)),rs.getBigDecimal(6),rs.getBigDecimal(7),rs.getBigDecimal(8)),
                today.minusDays(6),today.minusDays(13),today.minusDays(6),
                today.minusDays(6),today.minusDays(13),today.minusDays(6),
                start,id,start.toString().substring(0,7),id,end,
                start.isBefore(today.minusDays(13)) ? start : today.minusDays(13),today,id);
        var budget = totals.get(0).budget();
        var reserved = totals.get(0).reserved();
        var spent = totals.stream().map(Totals::month).reduce(BigDecimal.ZERO,BigDecimal::add);
        var week = totals.stream().map(t->t.driver().week()).reduce(BigDecimal.ZERO,BigDecimal::add);
        var prior = totals.stream().map(t->t.driver().previous()).reduce(BigDecimal.ZERO,BigDecimal::add);
        var drivers = totals.stream().map(Totals::driver).filter(d->d.delta().signum()!=0)
                .sorted(Comparator.comparing((Driver d)->d.delta().abs()).reversed().thenComparing(Driver::category))
                .limit(3).toList();
        // Use the higher of the pace estimate and the total already spent plus pending bills.
        BigDecimal estimate = today.getDayOfMonth()<7 ? null : spent.multiply(BigDecimal.valueOf(today.lengthOfMonth()))
                .divide(BigDecimal.valueOf(today.getDayOfMonth()),2,RoundingMode.HALF_UP).max(spent.add(reserved));
        var outliers = db.query("""
            select title,amount,expense_date from expenses
            where user_id=? and expense_date between ? and ? and amount>(
               select case when count(*)>=5 then 3*avg(amount) else null end from expenses
               where user_id=? and expense_date>=? and expense_date<?)
            order by amount desc,id desc limit 3
            """,(rs,i)->new Charge(rs.getString(1),rs.getBigDecimal(2),rs.getDate(3).toLocalDate()),
            id,today.minusDays(6),today,id,today.minusDays(66),today.minusDays(6));
        var repeats = db.query("""
            select min(title),amount,max(expense_date) from expenses
            where user_id=? and expense_date between ? and ?
            group by lower(trim(title)),amount
            having count(distinct extract(year from expense_date)*12+extract(month from expense_date))>=3
            order by amount desc,min(title) limit 4
            """,(rs,i)->new Charge(rs.getString(1),rs.getBigDecimal(2),rs.getDate(3).toLocalDate()),
            id,start.minusMonths(3),today);
        var goals = db.query("select title,target,saved,contribution,currency from assistant_goals where user_id=?",
                (rs,i)->new ReviewedActions.Goal(rs.getString(1),rs.getBigDecimal(2),rs.getBigDecimal(3),
                        rs.getBigDecimal(4),rs.getString(5)),id);
        return new Report(today,user.getCurrency(),week,prior,spent,budget,estimate,
                reserved,outliers,repeats,goals.isEmpty()?null:goals.get(0),drivers);
    }
}
