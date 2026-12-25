package com.tally.expenses.controller;

import com.tally.expenses.dto.*;
import com.tally.expenses.entity.User;
import com.tally.expenses.enums.ExpenseCategory;
import com.tally.expenses.service.ExpenseService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/expenses")
@SecurityRequirement(name = "bearerAuth")
@RequiredArgsConstructor
public class ExpenseController {
    private final ExpenseService service;

    @PostMapping
    @Operation(summary = "Add an expense to the signed-in account")
    public ResponseEntity<ExpenseResponse> create(@AuthenticationPrincipal User user,
                                                   @Valid @RequestBody ExpenseRequest body) {
        ExpenseResponse expense = service.create(user, body);
        return ResponseEntity.created(URI.create("/api/expenses/" + expense.id())).body(expense);
    }

    @GetMapping("/{id}")
    public ExpenseResponse get(@AuthenticationPrincipal User user, @PathVariable @Positive long id) {
        return service.get(user, id);
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(@AuthenticationPrincipal User user, @PathVariable @Positive long id,
                                  @Valid @RequestBody ExpenseRequest body) {
        return service.update(user, id, body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal User user, @PathVariable @Positive long id) {
        service.delete(user, id);
    }

    @GetMapping
    @Operation(summary = "List expenses, newest first. Dates are inclusive. Page is zero-based, size 1–100.")
    public ExpensePage list(@AuthenticationPrincipal User user,
                            @RequestParam(required = false) ExpenseCategory category,
                            @RequestParam(defaultValue = "") String q,
                            @RequestParam(defaultValue = "") String label,
                            @RequestParam(required = false) LocalDate startDate,
                            @RequestParam(required = false) LocalDate endDate,
                            @RequestParam(defaultValue = "0") int page,
                            @RequestParam(defaultValue = "10") int size) {
        return service.list(user, category, q, label, startDate, endDate, page, size);
    }

    @GetMapping("/summary")
    @Operation(summary = "Summarize all matching expenses across pages")
    public SpendingSummary summary(@AuthenticationPrincipal User user,
                                    @RequestParam(required = false) ExpenseCategory category,
                            @RequestParam(defaultValue = "") String q,
                            @RequestParam(defaultValue = "") String label,
                                    @RequestParam(required = false) LocalDate startDate,
                                    @RequestParam(required = false) LocalDate endDate) {
        return service.summary(user, category, q, label, startDate, endDate);
    }
}
