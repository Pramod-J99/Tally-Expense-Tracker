import Foundation
precondition(Money.paise("0.01") == 1)
precondition(Money.paise("23.5") == 2350)
precondition(Money.split("100", "3", "0")?.contains("1 × ₹33.34 and 2 × ₹33.33") == true)
precondition(Money.split("0.05", "1", "10")?.contains("₹0.06") == true)
precondition(Money.split("1200", "3", "10")?.contains("₹440.00") == true)
for bad in ["0.000","1e6","-5","0","", "1,000","9.9.9"] {
    precondition(Money.split(bad, "2", "") == nil)
}
precondition(Money.split("1","0","") == nil)
precondition(Money.split("1","2","101") == nil)
print("Amount and split tests passed")
