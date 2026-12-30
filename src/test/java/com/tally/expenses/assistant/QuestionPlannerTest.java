package com.tally.expenses.assistant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.*;
import static org.junit.jupiter.api.Assertions.*;
import static com.tally.expenses.assistant.QuestionPlanner.Tool.*;

class QuestionPlannerTest {
    @Test void diagnosticUsesOneFixedRequestAndSharesTheRateLimit() throws Exception {
        var mapper=new ObjectMapper();
        assertEquals("disabled",new QuestionPlanner(mapper,"").check(7));
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var count=new AtomicInteger();
        var body=new AtomicReference<String>();
        server.createContext("/",e -> {
            body.set(new String(e.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = """
                {"choices":[{"message":{"tool_calls":[{"function":{"name":"SUMMARY","arguments":"{}"}}]}}]}
                """.getBytes(StandardCharsets.UTF_8);
            int code = switch(count.incrementAndGet()) {
                case 1 -> 200;
                case 2 -> 401;
                case 3 -> 429;
                default -> 503;
            };
            e.sendResponseHeaders(code,response.length);
            e.getResponseBody().write(response);
            e.close();
        });
        server.start();
        try {
            var p=new QuestionPlanner(mapper,"private-key",URI.create("http://127.0.0.1:"+server.getAddress().getPort()));
            assertEquals("ready",p.check(12345678));
            assertFalse(body.get().contains("12345678"));
            assertFalse(body.get().contains("private-key"));
            assertEquals("SUMMARY",mapper.readTree(body.get()).at("/tool_choice/function/name").asText());
            assertEquals("denied",p.check(12345678));
            assertEquals("limited",p.check(12345678));
            assertEquals("unavailable",p.check(12345678));
            assertEquals("busy",p.check(12345678));
            assertEquals("fallback",p.choose(12345678,"Monthly report",true).mode());
            assertEquals(4,count.get());
        } finally { server.stop(0); }
    }

    @Test void unrelatedTextDoesNotTriggerBudgetOrSpendingReports() {
        var p=new QuestionPlanner(new ObjectMapper(),"");
        for (var q : List.of("What are the planets?", "Where is Delhi?", "Why is the sky blue?", "Tell me more"))
            assertEquals(List.of(HELP),p.choose(1,q,false).tools(),q);
        assertEquals(List.of(PLAN),p.choose(1,"How much money is left?",false).tools());
        assertEquals(List.of(BREAKDOWN),p.choose(1,"Where did my money go?",false).tools());
    }

    @Test void localModeNeedsNoKey() {
        var p = new QuestionPlanner(new ObjectMapper(),"");
        assertEquals(List.of(COMPARE,BREAKDOWN),p.choose(1,"Compare food spending",false).tools());
        assertEquals(List.of(HELP),p.choose(1,"Delete expenses",false).tools());
        assertEquals(List.of(PLAN),p.choose(1,"Can I save money?",true).tools());
        assertEquals(List.of(LARGEST),p.choose(1,"Top purchases",false).tools());
    }

    @Test void providerCannotChooseAnAccountOrMakeWrites() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        AtomicInteger calls = new AtomicInteger();
        var payload = new AtomicReference<String>();
        server.createContext("/", exchange -> {
            payload.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            String function = switch (calls.incrementAndGet()) {
                case 1 -> "{\"name\":\"COMPARE\",\"arguments\":\"{}\"}";
                case 2 -> "{\"name\":\"DELETE\",\"arguments\":\"{}\"}";
                case 3 -> "{\"name\":\"SUMMARY\",\"arguments\":\"{\\\"userId\\\":3}\"}";
                default -> "{}";
            };
            byte[] data = ("""
                {"choices":[{"message":{"tool_calls":[{"function":%s}]}}]}
                """).formatted(function).getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(calls.get()==4 ? 429 : 200,data.length);
            exchange.getResponseBody().write(data);
            exchange.close();
        });
        server.start();
        try {
            var p = new QuestionPlanner(new ObjectMapper(),"test-key",
                    URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            assertEquals("local",p.choose(1234567,"private",false).mode());
            assertEquals(List.of(HELP),p.choose(1,"my OTP is 000000",true).tools());
            assertEquals(List.of(HELP),p.choose(1,"help me with user@example.org",true).tools());
            assertEquals(0,calls.get());
            assertEquals(List.of(COMPARE),p.choose(1234567,"what changed?",true).tools());
            assertFalse(payload.get().contains("1234567"));
            assertFalse(payload.get().contains("private"));
            assertFalse(payload.get().contains("test-key"));
            for(int i=0;i<4;i++) assertEquals("fallback",p.choose(1234567,"food",true).mode());
            assertEquals(4,calls.get());
        } finally {server.stop(0);}
    }

    @Test void rejectBareCodesAndKeyLikeInputBeforeExternalCalls() {
        var planner = new QuestionPlanner(new ObjectMapper(),"test-key",URI.create("http://127.0.0.1:1/"));
        for (var text : List.of("123456","sk-private-example","my code is 004321","bearer a3434"))
            assertEquals("local",planner.choose(1,text,true).mode());
    }

    @Test void naturalRepliesStayTextOnly() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", e -> {
            byte[] response = """
                {"choices":[{"message":{"content":"Set aside essential bills first."}}]}
                """.getBytes(StandardCharsets.UTF_8);
            e.sendResponseHeaders(200,response.length);
            e.getResponseBody().write(response);
            e.close();
        });
        server.start();
        try {
            var p=new QuestionPlanner(new ObjectMapper(),"test-key",
                URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            var result = p.choose(1,"How do I start budgeting?",true);
            assertEquals(List.of(HELP),result.tools());
            assertEquals("Set aside essential bills first.",result.guidance());
        } finally {server.stop(0);}
    }
    @Test void modelCanOnlySuggestBoundedCategoryScenarios() throws Exception {
        var mapper=new ObjectMapper();
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var calls=new AtomicInteger();
        server.createContext("/", e -> {
            e.getRequestBody().readAllBytes();
            var args=switch(calls.incrementAndGet()) {
                case 1 -> Map.of("category","Food","percent",25);
                case 2 -> Map.of("category","Food","percent",101);
                case 3 -> Map.of("category","Shopping","percent",20,"userId",1);
                default -> Map.of("category","Unknown","percent",18);
            };
            var fn=Map.of("name","SIMULATE_CUT","arguments",mapper.writeValueAsString(args));
            var msg=Map.of("tool_calls",List.of(Map.of("function",fn)));
            byte[] bytes=mapper.writeValueAsBytes(Map.of("choices",List.of(Map.of("message",msg))));
            e.sendResponseHeaders(200,bytes.length);
            e.getResponseBody().write(bytes);
            e.close();
        });
        server.start();
        try {
            var p=new QuestionPlanner(mapper,"test-key",URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            var route=p.choose(1,"Trim grocery costs by a quarter",true);
            assertEquals(new QuestionPlanner.Cut("Food",25),route.cut());
            for(int i=0;i<3;i++) {
                var rejected=p.choose(1,"lower costs",true);
                assertEquals("fallback",rejected.mode());
                assertNull(rejected.cut());
            }
        } finally {server.stop(0);}
    }
}
