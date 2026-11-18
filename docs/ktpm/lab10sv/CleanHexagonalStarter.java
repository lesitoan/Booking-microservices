/*
 * UNIPAY CLEAN ENGINE - CLEAN & HEXAGONAL ARCHITECTURE LAB STARTER CODE
 * Học phần: Kiến trúc Phần mềm (Software Architecture)
 * 
 * HƯỚNG DẪN: Sinh viên đọc kỹ cấu trúc các package giả lập bên dưới
 * và hoàn thiện các vị trí được đánh dấu // TODO 1, // TODO 2, // TODO 3.
 * 
 * Biên dịch và chạy trực tiếp: java CleanHexagonalStarter.java
 */

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

public class CleanHexagonalStarter {

    public static void main(String[] args) {
        System.out.println("===================================================================");
        System.out.println("   UNIPAY CLEAN ENGINE - CLEAN & HEXAGONAL ARCHITECTURE SIMULATION ");
        System.out.println("===================================================================\n");

        // 1. Khoi tao cac Driven Adapters (Ha tang bên ngoài)
        PaymentRepositoryPort repositoryAdapter = new InMemoryPaymentRepositoryAdapter();
        PaymentGatewayPort gatewayAdapter = new MockStripePaymentGatewayAdapter();

        // 2. Khoi tao Lõi UseCase (Application Core) truyen cac Outbound Ports qua Constructor
        ProcessPaymentUseCase paymentUseCase = new ProcessPaymentService(repositoryAdapter, gatewayAdapter);

        // 3. Khoi tao Driving Adapter (Controller)
        PaymentRestController controller = new PaymentRestController(paymentUseCase);

        // 4. Gia lap Client gui HTTP Request hop le
        System.out.println("---> TEST 1: Thuc thi Giao dich Thanh toan Hop le (150.00 USD)");
        PaymentRequestDTO validRequest = new PaymentRequestDTO("CUST-8899", new BigDecimal("150.00"), "USD", "tok_visa_valid");
        PaymentResponseDTO response1 = controller.handlePaymentRequest(validRequest);
        System.out.println("   [HTTP 200 OK] Response: " + response1 + "\n");

        // 5. Gia lap Client gui HTTP Request loi (So tien am)
        System.out.println("---> TEST 2: Thuc thi Giao dich Khong hop le (So tien am -50.00 USD)");
        try {
            PaymentRequestDTO invalidRequest = new PaymentRequestDTO("CUST-8899", new BigDecimal("-50.00"), "USD", "tok_visa_valid");
            controller.handlePaymentRequest(invalidRequest);
        } catch (Exception e) {
            System.out.println("   [HTTP 400 Bad Request] Domain Protection Success: " + e.getMessage() + "\n");
        }

        // 6. Kiem tra du lieu trong Repository Adapter
        System.out.println("---> TEST 3: Kiem tra Du lieu trong Persistence Adapter");
        Optional<Payment> savedPayment = repositoryAdapter.findById(response1.getPaymentId());
        if (savedPayment.isPresent()) {
            System.out.println("   [DB Verification] Tim thay Don hang trong Memory DB: " + savedPayment.get());
        } else {
            System.out.println("   [ERROR] Khong tim thay don hang trong Memory DB!");
        }

        System.out.println("\n===================================================================");
        System.out.println("   DEMO COMPLETION STATUS: ALL ARCHITECTURAL BOUNDARIES VERIFIED!   ");
        System.out.println("===================================================================");
    }

    // =========================================================================
    // VÙNG 1: DOMAIN LAYER (POJO Pure Java - Khong nhung bat ky Framework nao)
    // =========================================================================

    public enum PaymentStatus {
        PENDING, SUCCESS, FAILED
    }

    // Value Object: Money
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

    // Domain Aggregate Root: Payment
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

        // =====================================================================
        // TODO 1: HOÀN THIỆN CÁC PHƯƠNG THỨC HÀNH VI (RICH DOMAIN LOGIC)
        // Sinh vien viet logic cap nhat trang thai thanh toan:
        // - Structural Method: markAsSuccess(String txRef) -> Chuyen status thanh SUCCESS, luu transactionReference
        // - Structural Method: markAsFailed(String reason) -> Chuyen status thanh FAILED
        // =====================================================================
        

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
    // VÙNG 2: USE CASE & PORTS LAYER (Application Core Boundaries)
    // =========================================================================

    // DTO Command truyen qua Inbound Port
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

    // INBOUND PORT (Driving Port - Khai bao UseCase Interface)
    public interface ProcessPaymentUseCase {
        Payment processPayment(PaymentCommand command);
    }

    // OUTBOUND PORTS (Driven Ports - Khai bao Interfaces cho Ha tang)
    public interface PaymentRepositoryPort {
        void save(Payment payment);
        Optional<Payment> findById(String paymentId);
    }

    public interface PaymentGatewayPort {
        String charge(Money money, String cardToken);
    }

    // =========================================================================
    // VÙNG 3: APPLICATION SERVICE IMPL (Trien khai Inbound Port)
    // =========================================================================

    public static class ProcessPaymentService implements ProcessPaymentUseCase {
        private final PaymentRepositoryPort repositoryPort;
        private final PaymentGatewayPort gatewayPort;

        // Constructor Injection (Dependency Inversion)
        public ProcessPaymentService(PaymentRepositoryPort repositoryPort, PaymentGatewayPort gatewayPort) {
            this.repositoryPort = repositoryPort;
            this.gatewayPort = gatewayPort;
        }

        @Override
        public Payment processPayment(PaymentCommand command) {
            // =================================================================
            // TODO 2: HOÀN THIỆN KỊCH BẢN USE CASE XỬ LÝ THANH TOÁN
            // Các bước thực hiện:
            // 1. Khoi tao Value Object Money tư command.getAmount() va command.getCurrency()
            // 2. Khoi tao Aggregate Root Payment voi ID ngau nhien (UUID.randomUUID().toString())
            // 3. Goi gatewayPort.charge(money, command.getCardToken())
            // 4. Neu thanh toan thanh cong (txRef != null): Goi payment.markAsSuccess(txRef)
            //    Neu co Exception: Goi payment.markAsFailed(e.getMessage())
            // 5. Goi repositoryPort.save(payment) de luu tru
            // 6. Tra ve doi tuong payment
            // =================================================================

            // TODO 2: VIẾT CODE CỦA SINH VIÊN TẠI ĐÂY
            
        }
    }

    // =========================================================================
    // VÙNG 4: ADAPTERS LAYER (Ha tang & Ngoai vi giao tiếp)
    // =========================================================================

    // DRIVING ADAPTER: REST Controller (Gia lap)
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

    // DRIVEN ADAPTER 1: Mock Stripe Payment Gateway
    public static class MockStripePaymentGatewayAdapter implements PaymentGatewayPort {
        @Override
        public String charge(Money money, String cardToken) {
            System.out.println("   [OUTBOUND ADAPTER] Connecting to External Stripe API... Charging " + money);
            if ("tok_invalid".equals(cardToken)) {
                throw new RuntimeException("Stripe API Rejected: Invalid Card Token!");
            }
            return "STRIPE-TX-" + System.currentTimeMillis();
        }
    }

    // DRIVEN ADAPTER 2: In-Memory Persistence Adapter
    public static class InMemoryPaymentRepositoryAdapter implements PaymentRepositoryPort {
        private final Map<String, Payment> database = new ConcurrentHashMap<>();

        @Override
        public void save(Payment payment) {
            // =================================================================
            // TODO 3: HOÀN THIỆN BỘ CHUYỂN ĐỔI LƯU TRỮ CSDL TẠM BẰNG MAP
            // Sinh vien thuc hien luu doi tuong payment vao Map 'database' voi key la payment.getPaymentId()
            // =================================================================
            // TODO 3: VIẾT CODE CỦA SINH VIÊN TẠI ĐÂY
            
        }

        @Override
        public Optional<Payment> findById(String paymentId) {
            return Optional.ofNullable(database.get(paymentId));
        }
    }

    // DTOs for REST Adapter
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
