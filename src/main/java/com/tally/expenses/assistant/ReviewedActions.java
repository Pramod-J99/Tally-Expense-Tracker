package com.tally.expenses.assistant;

import com.tally.expenses.dto.ExpenseRequest;
import com.tally.expenses.entity.User;
import com.tally.expenses.exception.InvalidRequestException;
import com.tally.expenses.service.ExpenseService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/finance/assistant")
@RequiredArgsConstructor
public class ReviewedActions {
    private final JdbcTemplate db;
    private final ExpenseService expenses;

    public record Review(@NotNull UUID reviewId, @AssertTrue @NotNull Boolean confirmed,
                         @NotNull @Pattern(regexp="INR|USD") String currency,
                         @NotEmpty @Size(max=5) List<@NotNull @Valid ExpenseRequest> items) {}
    public record Result(int count, boolean replay) {}

    private void lockCurrency(User user, String currency) {
        var current = db.queryForObject("select currency from app_users where id=? for update",String.class,user.getId());
        if (!currency.equals(current)) throw new InvalidRequestException("Your currency changed. Refresh and review again.");
    }

    // Serialize retries for this owner. All purchases and the receipt of confirmation commit together.
    @PostMapping("/reviewed-expenses")
    @Transactional
    public Result save(@AuthenticationPrincipal User user,@Valid @RequestBody Review review) {
        lockCurrency(user,review.currency());
        var id = review.reviewId().toString();
        var existing = db.queryForList("select item_count from reviewed_batches where user_id=? and review_id=?",
                Integer.class,user.getId(),id);
        if (!existing.isEmpty()) return new Result(existing.get(0),true);
        for (var item : review.items()) expenses.create(user,item);
        int count = review.items().size();
        db.update("insert into reviewed_batches(user_id,review_id,item_count) values(?,?,?)",user.getId(),id,count);
        return new Result(count,false);
    }

    public record Goal(@NotBlank @Size(max=60) String title,
                       @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal target,
                       @NotNull @PositiveOrZero @Digits(integer=10,fraction=2) BigDecimal saved,
                       @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal contribution,
                       @NotNull @Pattern(regexp="INR|USD") String currency) {}

    @PutMapping("/goal")
    @Transactional
    public Goal saveGoal(@AuthenticationPrincipal User user,@Valid @RequestBody Goal goal) {
        if (goal.saved().compareTo(goal.target())>0) throw new InvalidRequestException("Saved amount exceeds target.");
        lockCurrency(user,goal.currency());
        clearGoal(user);
        db.update("insert into assistant_goals(user_id,title,target,saved,contribution,currency) values(?,?,?,?,?,?)",
                user.getId(),goal.title().strip(),goal.target(),goal.saved(),goal.contribution(),goal.currency());
        return goal;
    }

    @DeleteMapping("/goal")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void clearGoal(@AuthenticationPrincipal User user) {
        db.update("delete from assistant_goals where user_id=?",user.getId());
    }
}
