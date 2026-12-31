package io.github.pramodj99.tally.preview;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Whole paise only. Give the first few people one extra paisa when necessary. */
public final class Bill {
    final long total, share;
    final int extra, people;
    Bill(String amount, String count, String tip) {
        if (!amount.matches("[0-9]{1,9}([.][0-9]{1,2})?") || !count.matches("[0-9]{1,3}")
                || !tip.matches("[0-9]{1,3}([.][0-9]{1,2})?")) throw new IllegalArgumentException();
        people=Integer.parseInt(count);
        BigDecimal percent=new BigDecimal(tip);
        if (people < 1 || people > 100 || percent.compareTo(BigDecimal.valueOf(100))>0)
            throw new IllegalArgumentException();
        total=new BigDecimal(amount).multiply(BigDecimal.valueOf(100).add(percent))
                .setScale(0,RoundingMode.HALF_UP).longValueExact();
        if (total<=0) throw new IllegalArgumentException();
        share=total/people;
        extra=(int)(total%people);
    }
    static String money(long n) { return "₹"+BigDecimal.valueOf(n,2).toPlainString(); }
    String result() {
        if (extra==0) return money(share)+(people==1 ? " total" : " each");
        return extra+" × "+money(share+1)+"\n"+(people-extra)+" × "+money(share);
    }
}
