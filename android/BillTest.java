package io.github.pramodj99.tally.preview;

public class BillTest {
    public static void main(String[] args) {
        assert new Bill("1200","3","10").result().equals("₹440.00 each");
        assert new Bill("100","3","0").result().equals("1 × ₹33.34\n2 × ₹33.33");
        assert new Bill("0.05","1","10").total==6;
        for(int i=1;i<=100;i++) {
            Bill b=new Bill("158.23",""+i,"7.5");
            assert b.total==17010;
            assert b.share*b.people+b.extra==b.total;
        }
        for(String[] input:new String[][]{{"0","1","0"},{"1","0","0"},{"2","3","110"},{"1.001","1","5"},{"-9","1","5"}}) {
            try { new Bill(input[0],input[1],input[2]); throw new AssertionError(); }
            catch(IllegalArgumentException expected) {}
        }
        System.out.println("Bill splitting and amount checks passed");
    }
}
