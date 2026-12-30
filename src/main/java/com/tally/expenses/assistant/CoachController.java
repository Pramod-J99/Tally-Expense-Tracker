package com.tally.expenses.assistant;

import com.tally.expenses.entity.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.List;

@RestController
@RequestMapping("/api/finance/assistant")
@RequiredArgsConstructor
public class CoachController {
    private final MoneyAssistant assistant;
    private final QuestionPlanner planner;

    public record Exchange(@NotBlank @Size(max=320) String question,
                           @NotBlank @Size(max=1600) String reply) {}
    public record Request(
            @NotNull @Pattern(regexp="(?:19[0-9]{2}|[2-9][0-9]{3})-(?:0[1-9]|1[0-2])") String month,
            @NotBlank @Size(max=320) String question,
            @NotNull @Size(max=3) List<@NotNull @Valid Exchange> history,
            @NotNull @AssertTrue Boolean consent) {}

    // Only these fields can leave the application. Never serialize a User, an expense or an Answer.
    public record Totals(String month, String currency, BigDecimal income, BigDecimal spending,
                         BigDecimal pendingBills, BigDecimal spendingLimit, BigDecimal previousSpending,
                         BigDecimal incomeRemaining, BigDecimal limitRemaining) {
        static Totals from(MoneyAssistant.Answer a) {
            var committed = a.spent().add(a.pending());
            return new Totals(a.month(), a.currency(), a.income(), a.spent(), a.pending(), a.budget(), a.previous(),
                    a.income().signum()==0 ? null : a.income().subtract(committed),
                    a.budget()==null ? null : a.budget().subtract(committed));
        }
    }
    public record Result(String status, String reply) {}

    @PostMapping("/conversation")
    public Result conversation(@AuthenticationPrincipal User user, @Valid @RequestBody Request request) {
        if (!planner.enabled()) return new Result("disabled", null);
        var route = new QuestionPlanner.Route(List.of(QuestionPlanner.Tool.PLAN), "local");
        // The read-only database transaction ends before inference starts.
        var data = assistant.answer(user, YearMonth.parse(request.month()), route, null, null, null, null);
        return planner.coach(user.getId(), request, Totals.from(data));
    }
}
