package com.tally.expenses.assistant;

import com.tally.expenses.entity.User;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.Map;

@RestController
@RequestMapping("/api/finance/assistant")
@SecurityRequirement(name="bearerAuth")
@RequiredArgsConstructor
public class AssistantController {
    private final MoneyAssistant assistant;
    private final QuestionPlanner planner;

    public record Question(
            @NotNull @Pattern(regexp="(?:19[0-9]{2}|[2-9][0-9]{3})-(?:0[1-9]|1[0-2])") String month,
            @NotBlank @Size(max=320) String question,
            @Positive @Digits(integer=10,fraction=2) BigDecimal income,
            @PositiveOrZero @Digits(integer=10,fraction=2) BigDecimal goal,
            @Size(min=1,max=32) String focus,
            @Positive @Digits(integer=10,fraction=2) BigDecimal purchase,
            @Min(1) @Max(100) @Digits(integer=3,fraction=0) BigDecimal percent,
            boolean cloud) {}

    public record Check(@NotNull @AssertTrue Boolean consent) {}

    @PostMapping("/check-ai")
    public Map<String,String> check(@AuthenticationPrincipal User user, @Valid @RequestBody Check request) {
        return Map.of("status",planner.check(user.getId()));
    }

    @GetMapping
    public Map<String,Boolean> capabilities() {
        return Map.of("cloud",planner.enabled());
    }

    @PostMapping
    public MoneyAssistant.Answer ask(@AuthenticationPrincipal User user,@Valid @RequestBody Question q) {
        boolean planning=q.income()!=null || q.goal()!=null || q.purchase()!=null;
        if (q.percent()!=null && (q.focus()==null || q.focus().isBlank() || planning))
            throw new com.tally.expenses.exception.InvalidRequestException("Choose one category and a percentage.");
        var route = q.percent()!=null
                ? new QuestionPlanner.Route(java.util.List.of(QuestionPlanner.Tool.BREAKDOWN),"local",null,
                        new QuestionPlanner.Cut(q.focus(),q.percent().intValueExact()))
                : planner.choose(user.getId(),q.question(),q.cloud() && !planning && q.focus()==null);
        return assistant.answer(user,YearMonth.parse(q.month()),route,q.income(),q.goal(),q.focus(),q.purchase());
    }
}
