package com.tally.expenses;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@org.springframework.scheduling.annotation.EnableScheduling
@SpringBootApplication
public class TallyApplication {
    public static void main(String[] args) {
        SpringApplication.run(TallyApplication.class, args);
    }
}
