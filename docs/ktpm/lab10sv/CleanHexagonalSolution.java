/*
 * UNIPAY CLEAN ENGINE - CLEAN & HEXAGONAL ARCHITECTURE LAB COMPLETE SOLUTION
 * Học phần: Kiến trúc Phần mềm (Software Architecture)
 * 
 * Đây là mã nguồn đáp án hoàn chỉnh cho bài thực hành Refactoring Clean & Hexagonal.
 * 
 * Biên dịch và chạy trực tiếp: java CleanHexagonalSolution.java
 */

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

public class CleanHexagonalSolution {

    public static void main(String[] args) {
        System.out.println("===================================================================");
        System.out.println("   UNIPAY CLEAN ENGINE - CLEAN & HEXAGONAL ARCHITECTURE SOLUTION   ");
        System.out.println("===================================================================\n");

        // 1. Khoi tao cac Driven Adapters (Outbound Adapters)
        PaymentRepositoryPort repositoryAdapter = new InMemoryPaymentRepositoryAdapter();
        PaymentGatewayPort gatewayAdapter = new MockStripePaymentGatewayAdapter();

        // 2. Khoi tao UseCase Service trong Lõi (Inject Outbound Ports)
        ProcessPaymentUseCase paymentUseCase = new ProcessPaymentService(repositoryAdapter, gatewayAdapter);

        // 3. Khoi tao Driving Adapter (REST Controller)
        PaymentRestController controller = new PaymentRestController(paymentUseCase);

        // 4. Test Case 1: Payment Hop le
        System.out.println("---> TEST 1: Thuc thi Giao dich Thanh toan Hop le (250.00 USD)");
        PaymentRequestDTO validRequest = new PaymentRequestDTO("CUST-9900", new BigDecimal("250.00"), "USD", "tok_visa_valid");
        PaymentResponseDTO response1 = controller.handlePaymentRequest(validRequest);
        System.out.println("   [HTTP 200 OK] Response: " + response1 + "\n");

        // 5. Test Case 2: Payment Khong hop le (Card Token bi tu choi)
        System.out.println("---> TEST 2: Thuc thi Giao dich bi Stripe Tu choi (tok_invalid)");
        PaymentRequestDTO invalidCardRequest = new PaymentRequestDTO("CUST-9900", new BigDecimal("100.00"), "USD", "tok_invalid");
        PaymentResponseDTO response2 = controller.handlePaymentRequest(invalidCardRequest);
        System.out.println("   [HTTP 200 OK - Business Handled] Response: " + response2 + "\n");

        // 6. Test Case 3: So tien am (Ngoai le Domain)
        System.out.println("---> TEST 3: Thuc thi Giao dich So tien am (-100.00 USD)");
        try {
            PaymentRequestDTO negativeRequest = new PaymentRequestDTO("CUST-9900", new BigDecimal("-100.00"), "USD", "tok_visa_valid");
            controller.handlePaymentRequest(negativeRequest);
        } catch (Exception e) {
            System.out.println("   [HTTP 400 Bad Request] Domain Protection Success: " + e.getMessage() + "\n");
        }

        // 7. Verification trong Persistence Adapter
        System.out.println("---> TEST 4: Verification trong Database Adapter");
        Optional<Payment> savedPayment = repositoryAdapter.findById(response1.getPaymentId());
        savedPayment.ifPresent(p -> System.out.println("   [DB Query] Tim thay Record: " + p));

        System.out.println("\n===================================================================");
        System.out.println("   SOLUTION EXECUTED SUCCESSFULLY: ALL BOUNDARIES VERIFIED CLEAN!   ");
        System.out.println("===================================================================");
    }

    // =========================================================================
    // DOMAIN LAYER (POJO Pure Java)
    // =========================================================================

    public enum PaymentStatus {
        PENDING, SUCCESS, FAILED
    }

    public static final class Money {
        private final BigDecimal amount;
        private final String currency;

        public Money(BigDecimal amount, String currency) {
            if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("So tien thanh toan phai lon hon 0!");
            }
            if (currency == null || currency.trim().isEmpty()) {
                throw new IllegalArgumentException("Don vi tien te khong duoc de rong!");
            }
            this.amount = amount;
            this.currency = currency;
        }

        public BigDecimal getAmount() { return amount; }
        public String getCurrency() { return currency; }

        @Override
        public String toString() { return amount + " " + currency; }
    }

    public static class Payment {
        private final String paymentId;
        private final String customerId;
        private final Money money;
        private PaymentStatus status;
        private String transactionReference;
        private final LocalDateTime createdAt;

        public Payment(String paymentId, String customerId, Money money) {
            if (paymentId == null || paymentId.trim().isEmpty()) {
                throw new IllegalArgumentException("Payment ID khong duoc de rong!");
            }
            if (customerId == null || customerId.trim().isEmpty()) {
                throw new IllegalArgumentException("Customer ID khong duoc de rong!");
            }
            this.paymentId = paymentId;
            this.customerId = customerId;
            this.money = Objects.requireNonNull(money, "Money object khong duoc null!");
            this.status = PaymentStatus.PENDING;
            this.createdAt = LocalDateTime.now();
        }

        // LỜI GIẢI TODO 1: Behavioral Methods
        public void markAsSuccess(String transactionReference) {
            this.status = PaymentStatus.SUCCESS;
            this.transactionReference = transactionReference;
        }

        public void markAsFailed(String reason) {
            this.status = PaymentStatus.FAILED;
            this.transactionReference = "FAILED: " + reason;
        }

        public String getPaymentId() { return paymentId; }
        public String getCustomerId() { return customerId; }
        public Money getMoney() { return money; }
        public PaymentStatus getStatus() { return status; }
        public String getTransactionReference() { return transactionReference; }
        public LocalDateTime getCreatedAt() { return createdAt; }

        @Override
        public String toString() {
            return "Payment{" +
                    "id='" + paymentId + '\'' +
                    ", customer='" + customerId + '\'' +
                    ", money=" + money +
                    ", status=" + status +
                    ", txRef='" + transactionReference + '\'' +
                    '}';
        }
    }

    // =========================================================================
    // USE CASE & PORTS LAYER
    // =========================================================================

    public static class PaymentCommand {
        private final String customerId;
        private final BigDecimal amount;
        private final String currency;
        private final String cardToken;

        public PaymentCommand(String customerId, BigDecimal amount, String currency, String cardToken) {
            this.customerId = customerId;
            this.amount = amount;
            this.currency = currency;
            this.cardToken = cardToken;
        }

        public String getCustomerId() { return customerId; }
        public BigDecimal getAmount() { return amount; }
        public String getCurrency() { return currency; }
        public String getCardToken() { return cardToken; }
    }

    public interface ProcessPaymentUseCase {
        Payment processPayment(PaymentCommand command);
    }

    public interface PaymentRepositoryPort {
        void save(Payment payment);
        Optional<Payment> findById(String paymentId);
    }

    public interface PaymentGatewayPort {
        String charge(Money money, String cardToken);
    }

    // =========================================================================
    // APPLICATION SERVICE IMPL
    // =========================================================================

    public static class ProcessPaymentService implements ProcessPaymentUseCase {
        private final PaymentRepositoryPort repositoryPort;
        private final PaymentGatewayPort gatewayPort;

        public ProcessPaymentService(PaymentRepositoryPort repositoryPort, PaymentGatewayPort gatewayPort) {
            this.repositoryPort = repositoryPort;
            this.gatewayPort = gatewayPort;
        }

        // LỜI GIẢI TODO 2: Process Payment Scenario Implementation
        @Override
        public Payment processPayment(PaymentCommand command) {
            Money money = new Money(command.getAmount(), command.getCurrency());
            String paymentId = "PAY-" + UUID.randomUUID().toString().substring(0, 8);
            Payment payment = new Payment(paymentId, command.getCustomerId(), money);

            try {
                String txRef = gatewayPort.charge(money, command.getCardToken());
                payment.markAsSuccess(txRef);
            } catch (Exception e) {
                payment.markAsFailed(e.getMessage());
            }

            repositoryPort.save(payment);
            return payment;
        }
    }

    // =========================================================================
    // ADAPTERS LAYER
    // =========================================================================

    public static class PaymentRestController {
        private final ProcessPaymentUseCase processPaymentUseCase;

        public PaymentRestController(ProcessPaymentUseCase processPaymentUseCase) {
            this.processPaymentUseCase = processPaymentUseCase;
        }

        public PaymentResponseDTO handlePaymentRequest(PaymentRequestDTO dto) {
            PaymentCommand command = new PaymentCommand(dto.getCustomerId(), dto.getAmount(), dto.getCurrency(), dto.getCardToken());
            Payment payment = processPaymentUseCase.processPayment(command);
            return new PaymentResponseDTO(payment.getPaymentId(), payment.getStatus().name(), payment.getTransactionReference());
        }
    }

    public static class MockStripePaymentGatewayAdapter implements PaymentGatewayPort {
        @Override
        public String charge(Money money, String cardToken) {
            System.out.println("   [OUTBOUND ADAPTER] Connecting to Stripe API... Charging " + money);
            if ("tok_invalid".equals(cardToken)) {
                throw new RuntimeException("Stripe API Rejected: Invalid Card Token!");
            }
            return "STRIPE-TX-" + System.currentTimeMillis();
        }
    }

    public static class InMemoryPaymentRepositoryAdapter implements PaymentRepositoryPort {
        private final Map<String, Payment> database = new ConcurrentHashMap<>();

        // LỜI GIẢI TODO 3: Persistence Adapter Save Implementation
        @Override
        public void save(Payment payment) {
            database.put(payment.getPaymentId(), payment);
            System.out.println("   [PERSISTENCE ADAPTER] Saved Payment Aggregate to Memory DB. Total records: " + database.size());
        }

        @Override
        public Optional<Payment> findById(String paymentId) {
            return Optional.ofNullable(database.get(paymentId));
        }
    }

    public static class PaymentRequestDTO {
        private final String customerId;
        private final BigDecimal amount;
        private final String currency;
        private final String cardToken;

        public PaymentRequestDTO(String customerId, BigDecimal amount, String currency, String cardToken) {
            this.customerId = customerId;
            this.amount = amount;
            this.currency = currency;
            this.cardToken = cardToken;
        }

        public String getCustomerId() { return customerId; }
        public BigDecimal getAmount() { return amount; }
        public String getCurrency() { return currency; }
        public String getCardToken() { return cardToken; }
    }

    public static class PaymentResponseDTO {
        private final String paymentId;
        private final String status;
        private final String transactionReference;

        public PaymentResponseDTO(String paymentId, String status, String transactionReference) {
            this.paymentId = paymentId;
            this.status = status;
            this.transactionReference = transactionReference;
        }

        public String getPaymentId() { return paymentId; }
        public String getStatus() { return status; }
        public String getTransactionReference() { return transactionReference; }

        @Override
        public String toString() {
            return "{" +
                    "paymentId='" + paymentId + '\'' +
                    ", status='" + status + '\'' +
                    ", txRef='" + transactionReference + '\'' +
                    '}';
        }
    }
}
