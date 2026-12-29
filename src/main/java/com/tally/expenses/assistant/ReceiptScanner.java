package com.tally.expenses.assistant;

import com.tally.expenses.exception.InvalidRequestException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/finance/assistant")
public class ReceiptScanner {
    private final Semaphore slot = new Semaphore(1);

    // Accept only raw grayscale pixels. The server creates the PGM header and chooses the filenames.
    @PostMapping(value="/scan", consumes="application/octet-stream")
    public Map<String,String> scan(@RequestParam int width,@RequestParam int height,HttpServletRequest request) {
        if (width<32 || height<32 || width>1500 || height>1500)
            throw new InvalidRequestException("Choose a clear receipt photo.");
        if (!slot.tryAcquire()) throw new InvalidRequestException("Scanner busy. Try again shortly.");
        try {
            int size = width*height;
            byte[] pixels = request.getInputStream().readNBytes(size+1);
            if (pixels.length!=size) throw new InvalidRequestException("Incomplete image. Try again.");
            return Map.of("text",read(width,height,pixels));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new InvalidRequestException("Scan interrupted.");
        } catch (IOException ex) {
            throw new InvalidRequestException("Scanner unavailable. Enter the expense manually.");
        } finally { slot.release(); }
    }

    private String read(int width,int height,byte[] pixels) throws IOException,InterruptedException {
        var dir = Files.createTempDirectory("tally-scan-");
        var input = dir.resolve("scan.pgm");
        var output = dir.resolve("result.txt");
        Process child = null;
        try {
            try (var stream = Files.newOutputStream(input)) {
                stream.write(("P5\n"+width+" "+height+"\n255\n").getBytes(StandardCharsets.US_ASCII));
                stream.write(pixels);
            }
            var builder = new ProcessBuilder("tesseract","scan.pgm","result","-l","eng","--psm","6")
                    .directory(dir.toFile()).redirectError(ProcessBuilder.Redirect.DISCARD)
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD);
            builder.environment().clear();
            builder.environment().put("OMP_THREAD_LIMIT","1");
            child = builder.start();
            if (!child.waitFor(15,TimeUnit.SECONDS) || child.exitValue()!=0 || Files.size(output)>20000)
                throw new InvalidRequestException("Could not scan that photo. Try a closer crop.");
            return Files.readString(output).strip();
        } finally {
            if (child!=null && child.isAlive()) child.destroyForcibly();
            Files.deleteIfExists(input);
            Files.deleteIfExists(output);
            Files.deleteIfExists(dir);
        }
    }
}
