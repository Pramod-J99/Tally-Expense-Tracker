package com.tally.expenses.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;

@Service
@RequiredArgsConstructor
public class RecurringService {
    private final JdbcTemplate db;

    public static LocalDate today() {
        return LocalDate.now(ZoneId.of("Asia/Kolkata"));
    }

    // Each occurrence and the advance to its next due date commit together.
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void postDue() {
        postFor(null);
    }

    @Transactional
    public void postForUser(long owner) {
        postFor(owner);
    }

    private void postFor(Long owner) {
        LocalDate today = today();
        String select = "select id, user_id, title, amount, category, custom_category, anchor_day, due " +
                "from entries where category is not null and due<=?";
        String lock = " order by id for update";
        var due = owner==null ? db.queryForList(select+lock,today) :
                db.queryForList(select+" and user_id=?"+lock,today,owner);
        for (var entry : due) {
            LocalDate date = ((java.sql.Date) entry.get("due")).toLocalDate();
            int anchor = (int) entry.get("anchor_day");
            while (!date.isAfter(today)) {
                db.update("""
                    insert into expenses(user_id,title,amount,expense_date,category,custom_category,created_at,description)
                    values(?,?,?,?,?,?,CURRENT_TIMESTAMP,'Monthly recurring expense')
                    """, entry.get("user_id"), entry.get("title"), entry.get("amount"), date,
                        entry.get("category"), entry.get("custom_category"));
                YearMonth next = YearMonth.from(date).plusMonths(1);
                date = next.atDay(Math.min(anchor, next.lengthOfMonth()));
            }
            db.update("update entries set due=? where id=?", date, entry.get("id"));
        }
    }
}
