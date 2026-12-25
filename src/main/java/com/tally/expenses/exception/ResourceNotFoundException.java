package com.tally.expenses.exception;

public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException() {
        super("Expense not found.");
    }
}
