package com.tally.expenses.assistant;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.*;
import java.util.List;
import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

class CoachTest {
    @Test void limitedHistoryPlainTextOnlyAndNoIdentifiers() throws Exception {
        var json=new ObjectMapper();
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var sent=new java.util.concurrent.atomic.AtomicReference<String>();
        var calls=new AtomicInteger();
        server.createContext("/",e->{
            sent.set(new String(e.getRequestBody().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8));
            String result=switch(calls.incrementAndGet()) {
                case 1 -> "{\"content\":\"Try delaying the purchase a week.\"}";
                case 2 -> "{\"content\":\"Saved\", \"tool_calls\":[{}]}";
                default -> "{\"content\":\"Visit https://example.com\"}";
            };
            byte[] body=("{\"choices\":[{\"message\":"+result+"}]}").getBytes();
            e.sendResponseHeaders(200,body.length);
            e.getResponseBody().write(body);
            e.close();
        });
        server.start();
        try {
            var planner=new QuestionPlanner(json,"server-secret",URI.create("http://127.0.0.1:"+server.getAddress().getPort()));
            var facts=new CoachController.Totals("2026-12","INR",BigDecimal.ZERO,new BigDecimal("4000"),
                    BigDecimal.ZERO,null,BigDecimal.ZERO,null,null);
            var old=new CoachController.Exchange("I need a phone","What is your price range?");
            var q=new CoachController.Request("2026-12","I want to spend 6000",List.of(old),true);
            assertEquals("disabled",planner.coach(9,new CoachController.Request(q.month(),q.question(),q.history(),false),facts).status());
            for(String unsafe:List.of("OTP 645432","my email is a@example.com","4111 1111 1111 1111","my pin is 9876","sk-private")) {
                assertEquals("private",planner.coach(9,new CoachController.Request(q.month(),unsafe,List.of(),true),facts).status());
                assertEquals("private",planner.coach(9,new CoachController.Request(q.month(),"and now?",
                        List.of(new CoachController.Exchange(unsafe,"example")),true),facts).status());
            }
            assertEquals(0,calls.get());
            assertEquals("ready",planner.coach(98374621,q,facts).status());
            var data=json.readTree(sent.get());
            assertFalse(data.get("store").asBoolean());
            assertFalse(data.has("tools"));
            assertTrue(data.at("/messages/0/content").asText().contains("4000"));
            assertEquals(old.question(),data.at("/messages/1/content").asText());
            assertEquals("assistant",data.at("/messages/2/role").asText());
            assertEquals(q.question(),data.at("/messages/3/content").asText());
            for(String term:List.of("server-secret","98374621","categories","title","userId"))
                assertFalse(sent.get().contains(term));
            for(int i=0;i<3;i++) assertEquals("unavailable",planner.coach(98374621,q,facts).status());
            assertEquals("busy",planner.coach(98374621,q,facts).status());
            assertEquals(4,calls.get());
        } finally { server.stop(0); }
    }
}
