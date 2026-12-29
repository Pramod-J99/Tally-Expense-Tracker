package com.tally.expenses.assistant;

import com.tally.expenses.entity.User;
import com.tally.expenses.service.RecurringService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.*;

import static com.tally.expenses.assistant.QuestionPlanner.Tool;
import static java.math.BigDecimal.ZERO;

@Service
@RequiredArgsConstructor
public class MoneyAssistant {
    private final JdbcTemplate db;

    public record Item(String label, BigDecimal amount) {}
    public record Category(String name, BigDecimal spent, BigDecimal previous, long count, long priorCount) {}
    public record Match(String title, java.time.LocalDate date, BigDecimal amount, long copies) {}
    public record Plan(BigDecimal income, BigDecimal target, BigDecimal proposed,
                       BigDecimal available, BigDecimal daily, int days, BigDecimal purchase) {}
    public record Simulation(int percent, BigDecimal saving, BigDecimal target,
                             BigDecimal roomAfterBills, BigDecimal netAfterBills) {}
    public record Answer(String month, String currency, String mode, List<Tool> tools, BigDecimal income,
                         BigDecimal spent, BigDecimal previous, BigDecimal budget, BigDecimal pending,
                         List<Item> categories, List<Item> changes, List<Item> largest, Plan plan,
                         Category focus, List<Match> duplicates, String guidance, Simulation simulation) {}

    // The provider call has already finished. Never hold a connection while waiting for AI.
    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Answer answer(User user, YearMonth month, QuestionPlanner.Route route,
                         BigDecimal expectedIncome, BigDecimal target, String focus, BigDecimal purchase) {
        long id = user.getId();
        var start = month.atDay(1);
        var end = month.plusMonths(1).atDay(1);
        var today = RecurringService.today();
        var now = new HashMap<String, BigDecimal>();
        var before = new HashMap<String, BigDecimal>();
        var counts = new HashMap<String, Long>();
        var priorCounts = new HashMap<String, Long>();
        db.query("""
            select category, custom_category, case when expense_date < ? then 0 else 1 end as current_period,
                   sum(amount) as total, count(*) as purchases
            from expenses where user_id=? and expense_date>=? and expense_date<?
            group by category, custom_category, current_period
            """, rs -> {
            String label = rs.getString("custom_category");
            if (label == null) {
                String name = rs.getString("category");
                label = name.charAt(0) + name.substring(1).toLowerCase(Locale.ROOT);
            }
            boolean current = rs.getInt("current_period")==1;
            (current ? counts : priorCounts).merge(label,rs.getLong("purchases"),Long::sum);
            (current ? now : before).merge(label,rs.getBigDecimal("total"),BigDecimal::add);
        },start,id,start.minusMonths(1),end);
        BigDecimal spent = sum(now);
        BigDecimal previous = sum(before);
        // Active monthly rules contribute once in every forecast month from their next due date.
        // Income rows are non-recurring, so only count them within this month.
        var figures = db.queryForObject("""
            select coalesce(sum(case when category is null then amount else 0 end),0) as income,
                   coalesce(sum(case when category is not null then amount else 0 end),0) as pending,
                   (select amount from budgets where user_id=? and period=?) as budget
            from entries where user_id=? and due<? and (category is not null or due>=?)
            """, (rs,i) -> new BigDecimal[]{rs.getBigDecimal("income"), rs.getBigDecimal("pending"),
                rs.getBigDecimal("budget")},id,month.toString(),id,end,start);
        BigDecimal income = figures[0], pending = figures[1], budget = figures[2];

        var tools = new LinkedHashSet<>(route.tools());
        Category category = null;
        Simulation simulation = null;
        if (route.cut()!=null) {
            focus=route.cut().category();
            int rate=route.cut().percent();
            var base=now.getOrDefault(focus,ZERO);
            var saving=base.multiply(BigDecimal.valueOf(rate)).movePointLeft(2).setScale(2,RoundingMode.DOWN);
            var after=spent.subtract(saving).add(pending);
            simulation=new Simulation(rate,saving,base.subtract(saving),
                    budget==null?null:budget.subtract(after), income.signum()==0?null:income.subtract(after));
        }
        if (focus!=null) {
            category = new Category(focus, now.getOrDefault(focus,ZERO), before.getOrDefault(focus,ZERO),
                    counts.getOrDefault(focus,0L), priorCounts.getOrDefault(focus,0L));
            tools.clear();
            tools.add(Tool.BREAKDOWN);
            if (route.tools().contains(Tool.COMPARE)) tools.add(Tool.COMPARE);
            if (route.tools().contains(Tool.LARGEST)) tools.add(Tool.LARGEST);
        }
        if (target!=null || expectedIncome!=null || purchase!=null) {
            tools.clear();
            tools.add(Tool.PLAN);
        }
        // Follow up automatically when the overview reveals a risk or a jump in spending.
        if (tools.contains(Tool.SUMMARY)) {
            if (budget!=null && spent.add(pending).compareTo(budget)>0) tools.add(Tool.PLAN);
            if (previous.signum()>0 && spent.compareTo(previous)>0) tools.add(Tool.COMPARE);
        }
        var changes = new HashMap<>(now);
        before.forEach((k,v) -> changes.merge(k,v.negate(),BigDecimal::add));
        List<Item> top = tools.contains(Tool.LARGEST) ? db.query("""
                select title,amount,expense_date from expenses where user_id=? and expense_date>=? and expense_date<?
                  and (?='' or coalesce(custom_category,concat(substring(category,1,1),lower(substring(category,2))))=?)
                order by amount desc, id desc limit 5
                """, (rs,i)->new Item(rs.getString(1)+" / "+rs.getDate(3),rs.getBigDecimal(2)),
                id,start,end,focus==null?"":focus,focus==null?"":focus) : List.of();
        List<Match> matches = tools.contains(Tool.DUPLICATES) ? db.query("""
                select min(title),expense_date,amount,count(*) from expenses
                where user_id=? and expense_date>=? and expense_date<?
                group by lower(trim(title)),expense_date,amount having count(*)>1
                order by expense_date desc, amount desc, min(title) limit 5
                """, (rs,i)->new Match(rs.getString(1),rs.getDate(2).toLocalDate(),
                rs.getBigDecimal(3),rs.getLong(4)),id,start,end) : List.of();

        Plan plan = null;
        if (tools.contains(Tool.PLAN)) {
            BigDecimal basis = expectedIncome==null ? income : expectedIncome;
            BigDecimal cap = target==null ? budget : basis.subtract(target);
            BigDecimal available = cap==null ? null : cap.subtract(spent).subtract(pending);
            if (purchase!=null && available!=null) available = available.subtract(purchase);
            int days = today.isBefore(start) ? month.lengthOfMonth() :
                    today.isBefore(end) ? month.lengthOfMonth()-today.getDayOfMonth()+1 : 0;
            BigDecimal daily = available==null || days==0 ? null :
                    available.max(ZERO).divide(BigDecimal.valueOf(days),2,RoundingMode.DOWN);
            plan = new Plan(basis,target,target==null ? null : cap,available,daily,days,purchase);
        }
        return new Answer(month.toString(),user.getCurrency(),route.mode(),List.copyOf(tools),
                income,spent,previous,budget,pending,rank(now),rank(changes).stream().limit(3).toList(),top,plan,category,matches,route.guidance(),simulation);
    }

    private static BigDecimal sum(Map<String,BigDecimal> amounts) {
        return amounts.values().stream().reduce(ZERO,BigDecimal::add);
    }

    private static List<Item> rank(Map<String,BigDecimal> amounts) {
        return amounts.entrySet().stream().filter(e->e.getValue().signum()!=0)
                .map(e->new Item(e.getKey(),e.getValue()))
                .sorted(Comparator.comparing((Item i)->i.amount().abs()).reversed().thenComparing(Item::label))
                .toList();
    }
}
