package com.tally.expenses.controller;

import com.tally.expenses.entity.User;
import com.tally.expenses.enums.ExpenseCategory;
import com.tally.expenses.exception.InvalidRequestException;
import com.tally.expenses.repository.ExpenseRepository;
import com.tally.expenses.service.RecurringService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/finance")
@SecurityRequirement(name = "bearerAuth")
@RequiredArgsConstructor
@Transactional
public class FinanceController {
    private final JdbcTemplate db;
    private final ExpenseRepository expenses;
    private final RecurringService recurring;

    public record Profile(@NotBlank @Size(max=100) String fullName,
                          @NotNull @Pattern(regexp="INR|USD") String currency,
                          @Size(max=180000) String photo) {}
    public record Budget(@NotNull @Pattern(regexp="[0-9]{4}-(0[1-9]|1[012])") String month,
                         @NotNull @PositiveOrZero @Digits(integer=10,fraction=2) BigDecimal amount) {}
    public record Entry(@NotBlank @Size(max=120) String title,
                        @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal amount,
                        @NotNull LocalDate date, ExpenseCategory category, @Size(max=32) String customCategory) {}
    public record Label(@NotBlank @Size(max=32) String name) {}

    @GetMapping
    @Transactional(readOnly=true)
    public Map<String,Object> overview(@AuthenticationPrincipal User user) {
        long id = user.getId();
        var result = new LinkedHashMap<String,Object>();
        result.put("currency",user.getCurrency());
        result.put("name",user.getFullName());
        result.put("photo",db.queryForObject("select photo from app_users where id=?",String.class,id));
        result.put("labels",db.queryForList("select label from labels where user_id=? order by label",String.class,id));
        result.put("budgets",db.query("select period, amount from budgets where user_id=?",
                (rs,i)->new Budget(rs.getString(1),rs.getBigDecimal(2)),id));
        result.put("entries",db.query("select * from entries where user_id=? order by due desc,id desc",
                (rs,i)->new LedgerRow(rs.getLong("id"),rs.getString("title"),rs.getBigDecimal("amount"),
                        rs.getDate("due").toLocalDate(),rs.getString("category"),rs.getString("custom_category")),id));
        result.put("daily",db.query("""
                select expense_date, sum(amount) from expenses where user_id=? group by expense_date
                """,(rs,i)->new DailyTotal(rs.getDate(1).toLocalDate(),rs.getBigDecimal(2)),id));
        return result;
    }

    public record LedgerRow(long id,String title,BigDecimal amount,LocalDate date,String category,String customCategory) {}
    public record DailyTotal(LocalDate date,BigDecimal amount) {}

    @PutMapping("/profile")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void profile(@AuthenticationPrincipal User user,@Valid @RequestBody Profile p) {
        if (p.photo()!=null && !p.photo().matches("data:image/jpeg;base64,[a-zA-Z0-9+/]+=*"))
            throw new InvalidRequestException("Use a small JPEG profile picture.");
        db.update("update app_users set full_name=?, currency=?, photo=? where id=?",
                p.fullName().strip(),p.currency(),p.photo(),user.getId());
    }

    @PutMapping("/budget")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void budget(@AuthenticationPrincipal User user,@Valid @RequestBody Budget b) {
        lockAccount(user);
        storeBudget(user,b);
    }

    public record ReviewedBudget(@NotNull @Valid Budget budget,
                                 @NotNull @PositiveOrZero @Digits(integer=10,fraction=2) BigDecimal previous) {}

    @PutMapping("/reviewed-budget")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void applyReviewedBudget(@AuthenticationPrincipal User user, @Valid @RequestBody ReviewedBudget review) {
        lockAccount(user);
        Budget b = review.budget();
        BigDecimal previous = db.queryForObject(
                "select coalesce(max(amount),0) from budgets where user_id=? and period=?",
                BigDecimal.class, user.getId(), b.month());
        if (b.amount().signum()<=0 || previous.compareTo(review.previous())!=0)
            throw new InvalidRequestException("Review the latest budget and create a fresh plan.");
        storeBudget(user,b);
    }

    private void storeBudget(User user, Budget b) {
        db.update("delete from budgets where user_id=? and period=?",user.getId(),b.month());
        if (b.amount().signum()>0)
            db.update("insert into budgets values(?,?,?)",user.getId(),b.month(),b.amount());
    }

    @PostMapping("/labels")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void addLabel(@AuthenticationPrincipal User user,@Valid @RequestBody Label label) {
        String name = label.name().strip();
        lockAccount(user);
        if (Arrays.stream(ExpenseCategory.values()).anyMatch(c->c.name().equalsIgnoreCase(name))
                || db.queryForObject("select count(*) from labels where user_id=? and lower(label)=lower(?)",
                    Integer.class,user.getId(),name)>0)
            throw new InvalidRequestException("That category already exists.");
        db.update("insert into labels values(?,?)",user.getId(),name);
    }

    private void lockAccount(User user) {
        db.queryForObject("select id from app_users where id=? for update",Long.class,user.getId());
    }

    @PostMapping("/entries")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void add(@AuthenticationPrincipal User user,@Valid @RequestBody Entry e) {
        if (e.customCategory()!=null && (e.category()!=ExpenseCategory.OTHER ||
                expenses.labelCount(user.getId(),e.customCategory())!=1))
            throw new InvalidRequestException("Unknown category.");
        if (e.category()!=null && e.date().isBefore(RecurringService.today().minusYears(5)))
            throw new InvalidRequestException("Choose a start date within the last five years.");
        db.update("""
                insert into entries(user_id,title,amount,due,category,custom_category,anchor_day)
                values(?,?,?,?,?,?,?)
                """,user.getId(),e.title().strip(),e.amount(),e.date(),
                e.category()==null?null:e.category().name(),e.customCategory(),e.date().getDayOfMonth());
        if (e.category()!=null) recurring.postForUser(user.getId());
    }

    @DeleteMapping("/entries/{id}")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal User user,@PathVariable long id) {
        if (db.update("delete from entries where id=? and user_id=?",id,user.getId())==0)
            throw new InvalidRequestException("Entry not found.");
    }
}
