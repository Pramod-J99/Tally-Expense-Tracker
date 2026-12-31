package io.github.pramodj99.tally;

import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class Api {
    static final String SITE = "https://tally-expense-tracker.onrender.com/";
    static final class Failure extends IOException {
        final int code;
        Failure(int status) { code = status; }
    }
    static JSONObject send(String path, String token, JSONObject body) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(SITE+"api/"+path).openConnection();
        try {
            c.setConnectTimeout(25000);
            c.setReadTimeout(120000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            if (token != null) c.setRequestProperty("Authorization","Bearer "+token);
            if (body != null) {
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type","application/json");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out=c.getOutputStream()) { out.write(bytes); }
            }
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) throw new Failure(code);
            try (InputStream in=c.getInputStream(); ByteArrayOutputStream result=new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                int n;
                while ((n=in.read(buffer))!=-1) {
                    if (result.size()+n > 1024*1024) throw new IOException();
                    result.write(buffer,0,n);
                }
                return new JSONObject(result.toString("UTF-8"));
            }
        } finally { c.disconnect(); }
    }
}
