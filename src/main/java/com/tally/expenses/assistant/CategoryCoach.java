package com.tally.expenses.assistant;

import com.tally.expenses.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Learn recurring merchant names from one account. Return only well-supported associations. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/finance/assistant")
public class CategoryCoach {
    private final JdbcTemplate db;
    public record Pattern(String title, String key, int matches) {}

    @GetMapping("/patterns")
    @Transactional(readOnly=true)
    public List<Pattern> patterns(@AuthenticationPrincipal User user) {
        // The user/date/id index bounds the scan even for long histories.
        var votes = new HashMap<String,Map<String,Integer>>();
        db.query("""
                select title, category, custom_category from expenses
                where user_id=? order by expense_date desc, id desc limit 200
                """, rs -> {
            String name = rs.getString(1).strip().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");
            String key = rs.getString(3)==null ? rs.getString(2) : ":"+rs.getString(3);
            votes.computeIfAbsent(name,k->new HashMap<>()).merge(key,1,Integer::sum);
        },user.getId());
        var patterns = new ArrayList<Pattern>();
        votes.forEach((title,histogram)->{
            int count = histogram.values().stream().mapToInt(Integer::intValue).sum();
            histogram.forEach((key,n)->{
                if (n>=2 && n*4>=count*3) patterns.add(new Pattern(title,key,n));
            });
        });
        patterns.sort(Comparator.comparingInt(Pattern::matches).reversed().thenComparing(Pattern::title));
        return patterns;
    }
}
