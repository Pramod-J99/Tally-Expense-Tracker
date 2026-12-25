package com.tally.expenses;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:tally;MODE=PostgreSQL;DB_CLOSE_DELAY=-1}",
        "spring.datasource.username=${TEST_DB_USERNAME:sa}",
        "spring.datasource.password=${TEST_DB_PASSWORD:}",
        "app.jwt.secret="
})
@AutoConfigureMockMvc
class ExpenseApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private static final String API = "/api/expenses";
    private static final String AUTH = "Authorization";
    private static final String EXPENSE = """
            {"title":"Tea","amount":4.25,"category":"FOOD","expenseDate":"2025-04-15"}
            """;

    private String account(String email) {
        return """
                {"email":"%s","password":"valid passphrase","fullName":"Test User"}
                """.formatted(email);
    }

    private String register(String email) throws Exception {
        String body = mvc.perform(post("/api/auth/register").contentType(APPLICATION_JSON).content(account(email)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.user.password").doesNotExist())
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("token").asText();
    }

    private String email() {
        return UUID.randomUUID() + "@example.org";
    }

    @Test
    void rejectsMissingAndInvalidTokens() throws Exception {
        mvc.perform(get(API)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.status").value(401));
        mvc.perform(get(API).header(AUTH, "Bearer not-a-token")).andExpect(status().isUnauthorized());
        mvc.perform(get(API).header(AUTH, "Bearer ")).andExpect(status().isUnauthorized());
    }

    @Test
    void normalizesEmailAndHandlesLogin() throws Exception {
        String email = email();
        register(email);
        mvc.perform(post("/api/auth/register").contentType(APPLICATION_JSON).content(account(email.toUpperCase())))
                .andExpect(status().isConflict());
        String login = """
                {"email":"%s","password":"valid passphrase"}
                """.formatted(email.toUpperCase());
        mvc.perform(post("/api/auth/login").contentType(APPLICATION_JSON).content(login))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email));
        mvc.perform(post("/api/auth/login").contentType(APPLICATION_JSON).content(login.replace("valid","wrong")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validatesExpensesAndFilterParameters() throws Exception {
        String auth = register(email());
        mvc.perform(post(API).header(AUTH, auth).contentType(APPLICATION_JSON)
                        .content(EXPENSE.replace("4.25", "0")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.amount").exists());
        mvc.perform(post(API).header(AUTH, auth).contentType(APPLICATION_JSON)
                        .content(EXPENSE.replace("{", "{\"userId\":12,")))
                .andExpect(status().isBadRequest());
        for (String query : new String[]{"?size=101", "?category=INVALID", "?startDate=wrong",
                "?startDate=2025-04-02&endDate=2025-04-01"}) {
            mvc.perform(get(API + query).header(AUTH, auth)).andExpect(status().isBadRequest());
        }
    }

    @Test
    void scopesEveryOperationAndAggregatesAcrossPages() throws Exception {
        String alice = register(email());
        String bob = register(email());
        String item = mvc.perform(post(API).header(AUTH, alice).contentType(APPLICATION_JSON).content(EXPENSE))
                .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
        mvc.perform(get(item).header(AUTH, bob)).andExpect(status().isNotFound());
        mvc.perform(put(item).header(AUTH, bob).contentType(APPLICATION_JSON).content(EXPENSE))
                .andExpect(status().isNotFound());
        mvc.perform(delete(item).header(AUTH, bob)).andExpect(status().isNotFound());
        mvc.perform(get(API).header(AUTH, bob)).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(API + "/summary").header(AUTH, bob)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(post(API).header(AUTH, alice).contentType(APPLICATION_JSON)
                        .content(EXPENSE.replace("FOOD", "OTHER").replace("04-15","04-16")))
                .andExpect(status().isCreated());
        mvc.perform(get(API + "?size=1&page=1").header(AUTH, alice))
                .andExpect(jsonPath("$.content[0].category").value("FOOD"))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get(API + "/summary").header(AUTH, alice)).andExpect(jsonPath("$.total").value(8.5));
        String filter = "?category=FOOD&startDate=2025-04-15&endDate=2025-04-15";
        mvc.perform(get(API + filter).header(AUTH, alice)).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(API + "/summary" + filter).header(AUTH, alice))
                .andExpect(jsonPath("$.total").value(4.25))
                .andExpect(jsonPath("$.categories[0].category").value("FOOD"));
        mvc.perform(put(item).header(AUTH, alice).contentType(APPLICATION_JSON)
                        .content(EXPENSE.replace("Tea", "Coffee"))).andExpect(status().isOk());
        mvc.perform(get(item).header(AUTH, alice)).andExpect(jsonPath("$.title").value("Coffee"));
        mvc.perform(delete(item).header(AUTH, alice)).andExpect(status().isNoContent());
        mvc.perform(get(item).header(AUTH, alice)).andExpect(status().isNotFound());
    }

    @org.springframework.test.context.bean.override.mockito.MockitoBean
    com.tally.expenses.service.ResetMailer mail;

    @Autowired com.tally.expenses.service.RecurringService recurring;

    @Test
    void protectsIncomeBudgetAndSettings() throws Exception {
        String alice = register(email());
        String bob = register(email());
        String route = "/api/finance";
        mvc.perform(get(route)).andExpect(status().isUnauthorized());
        mvc.perform(put(route+"/profile").header(AUTH,alice).contentType(APPLICATION_JSON)
                .content("""
                        {"fullName":"Taylor","currency":"USD","photo":null}
                        """)).andExpect(status().isNoContent());
        mvc.perform(put(route+"/budget").header(AUTH,alice).contentType(APPLICATION_JSON)
                .content("""
                        {"month":"2026-03","amount":1500}
                        """)).andExpect(status().isNoContent());
        mvc.perform(post(route+"/entries").header(AUTH,alice).contentType(APPLICATION_JSON)
                .content("""
                        {"date":"2026-03-01","title":"Salary","amount":3200.25}
                        """)).andExpect(status().isNoContent());
        var result = mvc.perform(get(route).header(AUTH,alice))
                .andExpect(jsonPath("$.name").value("Taylor"))
                .andExpect(jsonPath("$.currency").value("USD"))
                .andExpect(jsonPath("$.budgets[0].amount").value(1500))
                .andExpect(jsonPath("$.entries[0].amount").value(3200.25))
                .andReturn().getResponse();
        long id = json.readTree(result.getContentAsString()).at("/entries/0/id").asLong();
        mvc.perform(delete(route+"/entries/"+id).header(AUTH,bob)).andExpect(status().isBadRequest());
        mvc.perform(get(route).header(AUTH,bob)).andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.budgets").isEmpty()).andExpect(jsonPath("$.entries").isEmpty());
        mvc.perform(delete(route+"/entries/"+id).header(AUTH,alice)).andExpect(status().isNoContent());
    }

    @Test
    void searchesTitlesAndKeepsCustomLabelsPrivate() throws Exception {
        String alice = register(email());
        String bob = register(email());
        mvc.perform(post("/api/finance/labels").header(AUTH,alice).contentType(APPLICATION_JSON)
                .content("{\"name\":\"Books\"}")).andExpect(status().isNoContent());
        String item = EXPENSE.replace("\"FOOD\"","\"OTHER\",\"customCategory\":\"Books\"").replace("Tea","Java Guide");
        mvc.perform(post(API).header(AUTH,bob).contentType(APPLICATION_JSON).content(item))
                .andExpect(status().isBadRequest());
        mvc.perform(post(API).header(AUTH,alice).contentType(APPLICATION_JSON).content(item))
                .andExpect(status().isCreated());
        mvc.perform(get(API+"?q=ava&label=Books").header(AUTH,alice))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(API+"/summary?q=GUIDE").header(AUTH,alice))
                .andExpect(jsonPath("$.categories[0].customCategory").value("Books"));
        mvc.perform(get(API+"/summary?q=tea").header(AUTH,alice)).andExpect(jsonPath("$.count").value(0));
        mvc.perform(get(API+"?category=OTHER").header(AUTH,alice)).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void catchesUpMonthlyChargesOnceAndPreservesMonthEndAnchor() throws Exception {
        String auth = register(email());
        var today = com.tally.expenses.service.RecurringService.today();
        var january = java.time.LocalDate.of(today.getYear()-1,1,31);
        mvc.perform(post("/api/finance/entries").header(AUTH,auth).contentType(APPLICATION_JSON)
                .content("""
                    {"title":"Phone","amount":12,"date":"%s","category":"UTILITIES"}
                    """.formatted(january))).andExpect(status().isNoContent());
        recurring.postDue();
        var march = january.plusMonths(2);
        mvc.perform(get(API+"?startDate="+january+"&endDate="+march).header(AUTH,auth))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].expenseDate").value(march.toString()))
                .andExpect(jsonPath("$.content[1].expenseDate").value(january.plusMonths(1).toString()));
    }

    @Test
    void resetNeverEmailsAnUnregisteredAddress() throws Exception {
        org.mockito.Mockito.when(mail.ready()).thenReturn(true);
        mvc.perform(post("/api/auth/forgot-password").contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(java.util.Map.of("email",email()))))
                .andExpect(status().isNoContent()).andExpect(content().string(""));
        org.mockito.Mockito.verify(mail, org.mockito.Mockito.never())
                .send(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString());
    }

    @Test
    void providerFailureLeavesNoValidCodeOrSensitiveResponse() throws Exception {
        String address = email();
        register(address);
        org.mockito.Mockito.when(mail.ready()).thenReturn(true);
        var code = org.mockito.ArgumentCaptor.forClass(String.class);
        org.mockito.Mockito.doThrow(new org.springframework.mail.MailSendException("private provider error"))
                .when(mail).send(org.mockito.Mockito.eq(address),code.capture());
        mvc.perform(post("/api/auth/forgot-password").contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(java.util.Map.of("email",address))))
                .andExpect(status().isNoContent()).andExpect(content().string(""));
        mvc.perform(post("/api/auth/reset-password").contentType(APPLICATION_JSON)
                        .content(json.writeValueAsBytes(java.util.Map.of("email",address,"code",code.getValue(),
                                "password","new passphrase"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void resetIsSingleUseAndRevokesTokens() throws Exception {
        String address = email();
        String token = register(address);
        org.mockito.Mockito.when(mail.ready()).thenReturn(true);
        var body = "{\"email\":\""+address+"\"}";
        for (int i=0;i<2;i++) {
            mvc.perform(post("/api/auth/forgot-password").contentType(APPLICATION_JSON).content(body))
                    .andExpect(status().isNoContent());
        }
        var code = org.mockito.ArgumentCaptor.forClass(String.class);
        org.mockito.Mockito.verify(mail).send(org.mockito.Mockito.eq(address),code.capture());
        var request = """
              {"email":"%s","code":"%s","password":"fresh passphrase"}
              """.formatted(address,code.getValue());
        mvc.perform(post("/api/auth/reset-password").contentType(APPLICATION_JSON).content(request))
                .andExpect(status().isNoContent());
        mvc.perform(get(API).header(AUTH,token)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/reset-password").contentType(APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest());
    }
}
