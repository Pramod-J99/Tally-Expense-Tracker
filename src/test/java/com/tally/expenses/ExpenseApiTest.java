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
        "TALLY_AI_KEY=",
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
    @Test
    void assistantDiagnosticsRequireLoginAndConsent() throws Exception {
        var path="/api/finance/assistant/check-ai";
        mvc.perform(post(path).contentType("application/json").content("{\"consent\":true}"))
                .andExpect(status().isUnauthorized());
        var auth=register(email());
        for (String body: new String[]{"{}","{\"consent\":false}","{\"consent\":null}"})
            mvc.perform(post(path).header(AUTH,auth).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest());
        mvc.perform(post(path).header(AUTH,auth).contentType("application/json").content("{\"consent\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("disabled"));
    }
    @Test
    void assistantIsPrivateAndBudgetsNeedExplicitReview() throws Exception {
        String ask = "/api/finance/assistant";
        String save = "/api/finance/reviewed-budget";
        String auth = register(email()), other = register(email());
        String q = """
            {"month":"2025-04","question":"Compare categories and largest purchases","goal":100.25}
            """;
        mvc.perform(post(ask).contentType("application/json").content(q)).andExpect(status().isUnauthorized());
        mvc.perform(get(ask)).andExpect(status().isUnauthorized());
        mvc.perform(post(ask).header(AUTH,auth).contentType("application/json")
                .content(q.replace("2025-04","2025-14"))).andExpect(status().isBadRequest());
        mvc.perform(post(ask).header(AUTH,auth).contentType("application/json")
                .content(q.replace("{","{\"userId\":5,"))).andExpect(status().isBadRequest());
        for (String expense: new String[]{EXPENSE,EXPENSE.replace("04-15","03-01").replace("4.25","8.00")})
            mvc.perform(post(API).header(AUTH,auth).contentType("application/json").content(expense))
                    .andExpect(status().isCreated());
        mvc.perform(post("/api/finance/entries").header(AUTH,auth).contentType("application/json")
                .content("{\"date\":\"2025-04-01\",\"title\":\"Pay\",\"amount\":500}")).andExpect(status().isNoContent());
        mvc.perform(post(ask).header(AUTH,auth).contentType("application/json").content(q))
                .andExpect(status().isOk()).andExpect(jsonPath("$.spent").value(4.25))
                .andExpect(jsonPath("$.changes[0].amount").value(-3.75))
                .andExpect(jsonPath("$.income").value(500)).andExpect(jsonPath("$.plan.proposed").value(399.75))
                .andExpect(jsonPath("$.plan.available").value(395.50)).andExpect(jsonPath("$.budget").isEmpty());
        mvc.perform(post(ask).header(AUTH,other).contentType("application/json").content(q))
                .andExpect(status().isOk()).andExpect(jsonPath("$.spent").value(0))
                .andExpect(jsonPath("$.income").value(0)).andExpect(jsonPath("$.categories").isEmpty());
        String reviewed = """
            {"budget":{"month":"2025-04","amount":399.75},"previous":0}
            """;
        mvc.perform(put(save).header(AUTH,auth).contentType("application/json").content(reviewed))
                .andExpect(status().isNoContent());
        mvc.perform(put(save).header(AUTH,auth).contentType("application/json").content(reviewed))
                .andExpect(status().isBadRequest());
        mvc.perform(post(ask).header(AUTH,auth).contentType("application/json").content(q))
                .andExpect(jsonPath("$.budget").value(399.75));
        mvc.perform(post(ask).header(AUTH,other).contentType("application/json").content(q))
                .andExpect(jsonPath("$.budget").isEmpty());
    }

    @Test void assistantReservesUpcomingBillsAndRoundsDown() throws Exception {
        String auth = register(email());
        String month = java.time.YearMonth.from(com.tally.expenses.service.RecurringService.today()).plusMonths(1).toString();
        mvc.perform(post("/api/finance/entries").header(AUTH,auth).contentType("application/json")
                .content("""
                  {"date":"%s-06","title":"Rent","amount":300,"category":"OTHER"}
                  """.formatted(month))).andExpect(status().isNoContent());
        String body = mvc.perform(post("/api/finance/assistant").header(AUTH,auth).contentType("application/json")
                .content("""
                  {"month":"%s","question":"Plan a budget","income":500,"goal":100}
                  """.formatted(month))).andExpect(status().isOk())
                .andExpect(jsonPath("$.pending").value(300)).andExpect(jsonPath("$.plan.available").value(100))
                .andReturn().getResponse().getContentAsString();
        String later = java.time.YearMonth.parse(month).plusMonths(1).toString();
        mvc.perform(post("/api/finance/assistant").header(AUTH,auth).contentType("application/json")
                .content("""
                  {"month":"%s","question":"Plan my budget","income":500,"goal":250}
                  """.formatted(later))).andExpect(status().isOk())
                .andExpect(jsonPath("$.pending").value(300)).andExpect(jsonPath("$.plan.available").value(-50))
                .andExpect(jsonPath("$.plan.daily").value(0));
        var plan = json.readTree(body).path("plan");
        org.junit.jupiter.api.Assertions.assertEquals(10000/plan.get("days").asInt(),
            plan.get("daily").decimalValue().movePointRight(2).intValueExact());
    }

    @Test void chatDrillDownAndMatchesStayWithinAccountAndMonth() throws Exception {
        String me = register(email()), other = register(email());
        for (String item : new String[]{EXPENSE, EXPENSE.replace("Tea","TEA"),
                EXPENSE.replace("04-15","03-15"), EXPENSE.replace("FOOD","OTHER").replace("Tea","Lunch")})
            mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON).content(item))
                    .andExpect(status().isCreated());
        mvc.perform(post(API).header(AUTH,other).contentType(APPLICATION_JSON).content(EXPENSE))
                .andExpect(status().isCreated());
        String ask = "/api/finance/assistant";
        String q = """
            {"month":"2025-04","question":"Largest purchases","focus":"Food"}
            """;
        mvc.perform(post(ask).header(AUTH,me).contentType(APPLICATION_JSON).content(q))
            .andExpect(status().isOk()).andExpect(jsonPath("$.focus.count").value(2))
            .andExpect(jsonPath("$.focus.priorCount").value(1)).andExpect(jsonPath("$.focus.previous").value(4.25))
            .andExpect(jsonPath("$.focus.spent").value(8.5)).andExpect(jsonPath("$.largest.length()").value(2));
        String d = """
            {"month":"2025-04","question":"Any duplicates?"}
            """;
        mvc.perform(post(ask).header(AUTH,me).contentType(APPLICATION_JSON).content(d))
            .andExpect(status().isOk()).andExpect(jsonPath("$.duplicates.length()").value(1))
            .andExpect(jsonPath("$.duplicates[0].copies").value(2));
        mvc.perform(post(ask).header(AUTH,other).contentType(APPLICATION_JSON).content(d))
            .andExpect(status().isOk()).andExpect(jsonPath("$.duplicates").isEmpty());
    }

    @Test void hypotheticalPurchaseHasNoSideEffects() throws Exception {
        String me = register(email()), ask = "/api/finance/assistant";
        String q = """
            {"month":"2025-04","question":"Can I afford it?","income":30000,"goal":10000,"purchase":20000.01}
            """;
        mvc.perform(post(ask).header(AUTH,me).contentType(APPLICATION_JSON).content(q))
            .andExpect(status().isOk()).andExpect(jsonPath("$.plan.available").value(-0.01))
            .andExpect(jsonPath("$.plan.proposed").value(20000));
        mvc.perform(post(ask).header(AUTH,me).contentType(APPLICATION_JSON).content(q.replace("20000.01","-1")))
            .andExpect(status().isBadRequest());
        mvc.perform(post(ask).header(AUTH,me).contentType(APPLICATION_JSON)
                .content("{\"month\":\"2025-04\",\"question\":\"summary\"}"))
            .andExpect(jsonPath("$.spent").value(0)).andExpect(jsonPath("$.budget").isEmpty());
    }

    @Test void reviewedPurchasesRequireConsentAreAtomicAndReplaySafe() throws Exception {
        String me=register(email()), other=register(email());
        String path="/api/finance/assistant/reviewed-expenses";
        String review = """
            {"reviewId":"%s","confirmed":true,"currency":"INR","items":[%s,%s]}
            """.formatted(UUID.randomUUID(),EXPENSE,EXPENSE.replace("Tea","Lunch"));
        mvc.perform(post(path).contentType(APPLICATION_JSON).content(review)).andExpect(status().isUnauthorized());
        for (String invalid : new String[]{review.replace("true","false"),review.replace("INR","USD"),
                review.replace("\"Lunch\"","\"Lunch\",\"customCategory\":\"Unknown\"")})
            mvc.perform(post(path).header(AUTH,me).contentType(APPLICATION_JSON).content(invalid)).andExpect(status().isBadRequest());
        for (boolean replay:new boolean[]{false,true})
            mvc.perform(post(path).header(AUTH,me).contentType(APPLICATION_JSON).content(review))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.replay").value(replay));
        mvc.perform(get(API).header(AUTH,me)).andExpect(jsonPath("$.content.length()").value(2));
        mvc.perform(get(API).header(AUTH,other)).andExpect(jsonPath("$.content").isEmpty());
    }

    @Test void goalsAlertsAndReceiptsStayPrivate() throws Exception {
        String me=register(email()), other=register(email()), path="/api/finance/assistant";
        String goal = """
            {"title":"Laptop","currency":"INR","target":60000,"saved":10000,"contribution":5000}
            """;
        mvc.perform(put(path+"/goal").header(AUTH,me).contentType(APPLICATION_JSON).content(goal))
                .andExpect(status().isOk());
        var date = com.tally.expenses.service.RecurringService.today();
        for (var day : new java.time.LocalDate[]{date.minusMonths(2),date.minusMonths(1),date,
                date.minusDays(8),date.minusDays(10),date.minusDays(14),date.minusDays(20)})
            mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON)
                .content(EXPENSE.replace("2025-04-15",day.toString()))).andExpect(status().isCreated());
        mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON)
                .content(EXPENSE.replace("2025-04-15",date.toString()).replace("4.25","100"))).andExpect(status().isCreated());
        mvc.perform(get(path+"/checkup").header(AUTH,me)).andExpect(status().isOk())
                .andExpect(jsonPath("$.week").value(104.25)).andExpect(jsonPath("$.outliers[0].amount").value(100))
                .andExpect(jsonPath("$.repeats[0].title").value("Tea")).andExpect(jsonPath("$.goal.title").value("Laptop"));
        mvc.perform(get(path+"/checkup").header(AUTH,other)).andExpect(jsonPath("$.week").value(0))
                .andExpect(jsonPath("$.repeats").isEmpty()).andExpect(jsonPath("$.goal").isEmpty());
        mvc.perform(delete(path+"/goal").header(AUTH,me)).andExpect(status().isNoContent());
        mvc.perform(get(path+"/checkup").header(AUTH,me)).andExpect(jsonPath("$.goal").isEmpty());
        mvc.perform(post(path+"/scan?width=128&height=128").header(AUTH,me)
                .contentType("application/octet-stream").content("short")).andExpect(status().isBadRequest());
    }

    @Test void patternsLearnOnlyFromThisAccountAndAbstainOnConflicts() throws Exception {
        String path="/api/finance/assistant/patterns";
        String me=register(email()), other=register(email());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        for(String row:new String[]{EXPENSE,EXPENSE.replace("Tea","TEA")})
            mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON).content(row))
                    .andExpect(status().isCreated());
        mvc.perform(get(path).header(AUTH,me)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("tea"))
                .andExpect(jsonPath("$[0].key").value("FOOD"))
                .andExpect(jsonPath("$[0].matches").value(2));
        mvc.perform(get(path).header(AUTH,other)).andExpect(jsonPath("$").isEmpty());
        mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON)
                .content(EXPENSE.replace("FOOD","OTHER"))).andExpect(status().isCreated());
        mvc.perform(get(path).header(AUTH,me)).andExpect(jsonPath("$").isEmpty());
    }

    @Test void weeklyDriversRespectDateBoundariesCustomLabelsAndPrivacy() throws Exception {
        var today = com.tally.expenses.service.RecurringService.today();
        String path="/api/finance/assistant/checkup";
        String me=register(email()), other=register(email());
        mvc.perform(post("/api/finance/labels").header(AUTH,me).contentType(APPLICATION_JSON)
                .content("{\"name\":\"College\"}")).andExpect(status().isNoContent());
        for (int days:new int[]{0,6,7,13,14}) {
            String row=EXPENSE.replace("2025-04-15",today.minusDays(days).toString());
            if (days==6) row=row.replace("\"FOOD\"","\"OTHER\",\"customCategory\":\"College\"").replace("4.25","15.25");
            mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON).content(row))
                    .andExpect(status().isCreated());
        }
        mvc.perform(get(path).header(AUTH,me)).andExpect(status().isOk())
            .andExpect(jsonPath("$.week").value(19.5)).andExpect(jsonPath("$.priorWeek").value(8.5))
            .andExpect(jsonPath("$.drivers.length()").value(2))
            .andExpect(jsonPath("$.drivers[0].category").value("College"))
            .andExpect(jsonPath("$.drivers[0].week").value(15.25))
            .andExpect(jsonPath("$.drivers[1].category").value("Food"))
            .andExpect(jsonPath("$.drivers[1].count").value(1))
            .andExpect(jsonPath("$.drivers[1].priorCount").value(2));
        mvc.perform(get(path).header(AUTH,other)).andExpect(jsonPath("$.drivers").isEmpty());
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test @org.springframework.transaction.annotation.Transactional
    void creatingARuleDoesNotProcessOtherAccounts() throws Exception {
        String first=email(), me=register(first), other=register(email());
        var today = com.tally.expenses.service.RecurringService.today();
        jdbc.update("""
                insert into entries(user_id,title,amount,due,category,anchor_day)
                select id,'Due bill',42,?,'OTHER',? from app_users where email=?
                """,today,today.getDayOfMonth(),first);
        mvc.perform(post("/api/finance/entries").header(AUTH,other).contentType(APPLICATION_JSON)
                .content("""
                    {"title":"Rent","amount":12,"date":"%s","category":"UTILITIES"}
                    """.formatted(today))).andExpect(status().isNoContent());
        mvc.perform(get(API).header(AUTH,other)).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(API).header(AUTH,me)).andExpect(jsonPath("$.totalElements").value(0));
        recurring.postDue();
        mvc.perform(get(API).header(AUTH,me)).andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test void spendingSimulationIsAccurateAndReadOnly() throws Exception {
        String path="/api/finance/assistant", me=register(email());
        var month=java.time.YearMonth.from(com.tally.expenses.service.RecurringService.today()).plusMonths(1);
        mvc.perform(post(API).header(AUTH,me).contentType(APPLICATION_JSON)
                .content(EXPENSE.replace("2025-04-15",month+"-01"))).andExpect(status().isCreated());
        mvc.perform(post("/api/finance/entries").header(AUTH,me).contentType(APPLICATION_JSON)
                .content("""
                    {"title":"Rent","amount":10,"date":"%s-05","category":"OTHER"}
                    """.formatted(month))).andExpect(status().isNoContent());
        mvc.perform(put("/api/finance/budget").header(AUTH,me).contentType(APPLICATION_JSON)
                .content("""
                    {"month":"%s","amount":12}
                    """.formatted(month))).andExpect(status().isNoContent());
        String cut="""
                {"question":"Category breakdown","month":"%s","focus":"Food","percent":15}
                """.formatted(month);
        mvc.perform(post(path).header(AUTH,me).contentType(APPLICATION_JSON).content(cut))
                .andExpect(status().isOk()).andExpect(jsonPath("$.simulation.saving").value(0.63))
                .andExpect(jsonPath("$.simulation.target").value(3.62))
                .andExpect(jsonPath("$.simulation.roomAfterBills").value(-1.62))
                .andExpect(jsonPath("$.simulation.netAfterBills").isEmpty());
        mvc.perform(post(path).header(AUTH,me).contentType(APPLICATION_JSON)
                .content(cut.replace("15}","100}"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.spent").value(4.25)).andExpect(jsonPath("$.budget").value(12))
                .andExpect(jsonPath("$.simulation.target").value(0))
                .andExpect(jsonPath("$.simulation.roomAfterBills").value(2));
    }

    @Test void invalidAndMixedSimulationsAreRejected() throws Exception {
        var me=register(email());
        for (String fields : new String[]{"\"percent\":20","\"focus\":\"Food\",\"percent\":101",
                "\"focus\":\"Food\",\"percent\":0","\"focus\":\"Food\",\"percent\":-2",
                "\"focus\":\"Food\",\"percent\":1.2","\"focus\":\"Food\",\"percent\":20,\"purchase\":100"}) {
            mvc.perform(post("/api/finance/assistant").header(AUTH,me).contentType(APPLICATION_JSON)
                    .content("{\"month\":\"2026-10\",\"question\":\"Cut\","+fields+"}"))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test void coachRequiresAuthAndExplicitConsentAndValidatesContext() throws Exception {
        var path="/api/finance/assistant/conversation";
        String body="""
                {"month":"2026-12","question":"Can I manage rent?","history":[],"consent":true}
                """;
        mvc.perform(post(path).contentType(APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
        var auth=register(email());
        mvc.perform(post(path).header(AUTH,auth).contentType(APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("disabled"));
        for (String bad:java.util.List.of(body.replace("true","false"),body.replace("[]","[null]"),
                body.replace("[]","[{\"question\":\"\",\"reply\":\"ok\"}]"),body.replace("[]","[{\"role\":\"system\"}]"),
                body.replace("[]","["+"{\"question\":\"hi\",\"reply\":\"ok\"},".repeat(3)+"{\"question\":\"hi\",\"reply\":\"ok\"}]"),
                body.replace("Can I manage rent?","x".repeat(321)))) {
            mvc.perform(post(path).header(AUTH,auth).contentType(APPLICATION_JSON).content(bad))
                    .andExpect(status().isBadRequest());
        }
    }
}
