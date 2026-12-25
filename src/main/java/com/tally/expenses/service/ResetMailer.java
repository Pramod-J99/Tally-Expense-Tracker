package com.tally.expenses.service;

import org.springframework.core.env.Environment;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

@Component
public class ResetMailer {
    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    private final String from;

    public ResetMailer(Environment env) {
        sender.setHost(env.getProperty("MAIL_HOST", ""));
        sender.setPort(env.getProperty("MAIL_PORT",Integer.class,587));
        sender.setUsername(env.getProperty("MAIL_USER",""));
        sender.setPassword(env.getProperty("MAIL_PASSWORD",""));
        String address = env.getProperty("MAIL_FROM","");
        from = address.isBlank()?sender.getUsername():address;
        var options = sender.getJavaMailProperties();
        options.setProperty("mail.smtp.auth",Boolean.toString(!sender.getUsername().isBlank()));
        boolean local = "127.0.0.1".equals(sender.getHost()) && sender.getUsername().isBlank();
        options.setProperty("mail.smtp.starttls.enable",Boolean.toString(!local));
        options.setProperty("mail.smtp.starttls.required",Boolean.toString(!local));
        options.setProperty("mail.smtp.ssl.checkserveridentity","true");
        for (String key : new String[]{"timeout","connectiontimeout","writetimeout"})
            options.setProperty("mail.smtp."+key,"10000");
    }

    public boolean ready() {
        return !sender.getHost().isBlank() && !from.isBlank();
    }

    public void send(String email, String otp) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Reset your Tally password");
        message.setText("Your Tally code is "+otp+". It expires in 10 minutes. Never share this code. "
                +"If you didn't request a reset, ignore this email.");
        sender.send(message);
    }
}
