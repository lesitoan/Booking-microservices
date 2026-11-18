import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;

/**
 * 
 * Hướng dẫn: Sinh viên chạy file này để xem kịch bản mã nguồn Anemic cũ,
 * sau đó tiến hành hoàn thiện các khối code ở phần // TODO bên dưới.
 */
public class AnemicOrderApplicationStarter {

    public static void main(String[] args) {
        System.out.println("=================================================================");
        System.out.println("   DEMO 1: MÃ NGUỒN CŨ (ANEMIC DOMAIN MODEL - PROCEDURAL CODE)   ");
        System.out.println("=================================================================");

        // Mô phỏng mã nguồn Anemic cũ
        AnemicOrder legacyOrder = new AnemicOrder();
        legacyOrder.setId("ORD-999");
        legacyOrder.setCustomerName("Nguyen Van A");
        legacyOrder.setStatus("PENDING");
        legacyOrder.setTotalAmount(100.0); // Dùng double thô
        legacyOrder.setCurrency("USD");

        AnemicOrderService legacyService = new AnemicOrderService();

        // Nguy cơ 1: Bất kỳ ai cũng có thể can thiệp sửa lung tung dữ liệu vì có Public
        // Setters
        System.out.println("[ANEMIC RISK] Cố tình gán tiền âm và đổi trạng thái bừa bãi qua Setter:");
        legacyOrder.setTotalAmount(-500.0); // Không ai ngăn cản!
        legacyOrder.setStatus("PAID"); // Đổi trạng thái trực tiếp không qua kiểm tra!
        System.out.println(
                "  -> Legacy Order Status: " + legacyOrder.getStatus() + ", Total: " + legacyOrder.getTotalAmount());

        System.out.println("\n=================================================================");
        System.out.println("   DEMO 2: KIỂM THỬ RICH DOMAIN MODEL (SAU KHI THỰC HIỆN TODO)    ");
        System.out.println("=================================================================");

        runStudentRefactoredDemo();
    }

    private static void runStudentRefactoredDemo() {
        System.out.println("[TESTING STUDENT REFACTORED CODE]");

        try {
            // TODO: Sinh viên kiểm thử code Rich DDD sau khi hoàn thành các TODO bên dưới
            System.out.println(
                    ">> Hãy hoàn thiện các TODO 1, TODO 2, TODO 3, TODO 4 bên dưới để chạy thử kịch bản này! <<");

            // Ví dụ kịch bản mong đợi sau khi sinh viên hoàn thiện TODO:
            /*
             * Money initialBalance = new Money(new BigDecimal("200.00"),
             * Currency.getInstance("USD"));
             * Address shippingAddr = new Address("123 Nguyen Hue", "Ho Chi Minh", "70000");
             * RichOrder order = new RichOrder("ORD-2026", "Tran Thi B", shippingAddr);
             * 
             * order.addItem("PROD-1", "Laptop Stand", 2, new Money(new BigDecimal("50.00"),
             * Currency.getInstance("USD")));
             * System.out.println("Order total after adding item: " +
             * order.getTotalAmount());
             * 
             * order.pay(new Money(new BigDecimal("100.00"), Currency.getInstance("USD")));
             * System.out.println("Order Status after Payment: " + order.getStatus());
             * System.out.println("Emitted Domain Events count: " +
             * order.getDomainEvents().size());
             */

        } catch (Exception e) {
            System.err.println("[ERROR IN TEST] " + e.getMessage());
        }
    }

    // =========================================================================
    // PHẦN A: LEGACY ANEMIC DOMAIN MODEL (MÃ NGUỒN CŨ - BỊ LỖI)
    // =========================================================================

    public static class AnemicOrder {
        private String id;
        private String customerName;
        private String status; // PENDING, PAID, CANCELLED
        private double totalAmount; // Primitive obsession
        private String currency;

        public String getId() {
            return id;
        }

        public void setId(String id) {
            this.id = id;
        }

        public String getCustomerName() {
            return customerName;
        }

        public void setCustomerName(String customerName) {
            this.customerName = customerName;
        }

        public String getStatus() {
            return status;
        }

        public void setStatus(String status) {
            this.status = status;
        }

        public double getTotalAmount() {
            return totalAmount;
        }

        public void setTotalAmount(double totalAmount) {
            this.totalAmount = totalAmount;
        }

        public String getCurrency() {
            return currency;
        }

        public void setCurrency(String currency) {
            this.currency = currency;
        }
    }

    public static class AnemicOrderService {
        // God class chứa toàn bộ logic thủ tục (Procedural)
        public void processPayment(AnemicOrder order, double amount) {
            if ("PENDING".equals(order.getStatus())) {
                if (amount >= order.getTotalAmount()) {
                    order.setStatus("PAID");
                    System.out.println("Legacy Order " + order.getId() + " paid successfully.");
                } else {
                    System.out.println("Not enough money!");
                }
            } else {
                System.out.println("Order is not pending!");
            }
        }
    }

    // =========================================================================
    // PHẦN B: RICH DOMAIN MODEL (SINH VIÊN HOÀN THIỆN CÁC TODO BÊN DƯỚI)
    // =========================================================================

    // -------------------------------------------------------------------------
    // TODO 1: THIẾT KẾ VALUE OBJECTS BẤT BIẾN (Money & Address)
    // -------------------------------------------------------------------------

    public static final class Money {
        private final BigDecimal amount;
        private final Currency currency;

        public Money(BigDecimal amount, Currency currency) {
            // TODO 1.1: Kiểm tra amount không null và không âm (< 0), currency không null.
            // Ném IllegalArgumentException nếu vi phạm.
            if (amount == null || amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Amount cannot be null or negative");
            }
            if (currency == null) {
                throw new IllegalArgumentException("Currency cannot be null");
            }
            this.amount = amount.setScale(2, RoundingMode.HALF_UP);
            this.currency = currency;
        }

        public BigDecimal getAmount() {
            return amount;
        }

        public Currency getCurrency() {
            return currency;
        }

        public Money add(Money other) {
            // TODO 1.2: Kiểm tra cùng loại tiền tệ, trả về đối tượng Money MỚI chứa tổng số
            // tiền.
            checkSameCurrency(other);
            return new Money(this.amount.add(other.amount), this.currency);
        }

        public Money multiply(int factor) {
            // TODO 1.3: Trả về đối tượng Money MỚI sau khi nhân với hệ số factor.
            return new Money(this.amount.multiply(new BigDecimal(factor)), this.currency);
        }

        private void checkSameCurrency(Money other) {
            if (!this.currency.equals(other.currency)) {
                throw new IllegalArgumentException("Cannot operate on different currencies: "
                        + this.currency + " vs " + other.currency);
            }
        }

        @Override
        public boolean equals(Object o) {
            if (this == o)
                return true;
            if (o == null || getClass() != o.getClass())
                return false;
            Money money = (Money) o;
            return amount.compareTo(money.amount) == 0 && Objects.equals(currency, money.currency);
        }

        @Override
        public int hashCode() {
            return Objects.hash(amount, currency);
        }

        @Override
        public String toString() {
            return amount + " " + currency.getCurrencyCode();
        }
    }

    public static final class Address {
        private final String street;
        private final String city;
        private final String zipCode;

        public Address(String street, String city, String zipCode) {
            // TODO 1.4: Validation không được để trống (null hoặc empty string)
            if (street == null || street.trim().isEmpty())
                throw new IllegalArgumentException("Street required");
            if (city == null || city.trim().isEmpty())
                throw new IllegalArgumentException("City required");
            if (zipCode == null || zipCode.trim().isEmpty())
                throw new IllegalArgumentException("ZipCode required");
            this.street = street;
            this.city = city;
            this.zipCode = zipCode;
        }

        public String getStreet() {
            return street;
        }

        public String getCity() {
            return city;
        }

        public String getZipCode() {
            return zipCode;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o)
                return true;
            if (o == null || getClass() != o.getClass())
                return false;
            Address address = (Address) o;
            return Objects.equals(street, address.street) &&
                    Objects.equals(city, address.city) &&
                    Objects.equals(zipCode, address.zipCode);
        }

        @Override
        public int hashCode() {
            return Objects.hash(street, city, zipCode);
        }
    }

    // -------------------------------------------------------------------------
    // TODO 3: DOMAIN EVENTS (SỰ KIỆN MIỀN BẤT BIẾN)
    // -------------------------------------------------------------------------

    public interface DomainEvent {
        LocalDateTime getOccurredOn();
    }

    public static class OrderPaidEvent implements DomainEvent {
        private final String orderId;
        private final Money amountPaid;
        private final LocalDateTime occurredOn;

        public OrderPaidEvent(String orderId, Money amountPaid) {
            this.orderId = orderId;
            this.amountPaid = amountPaid;
            this.occurredOn = LocalDateTime.now();
        }

        public String getOrderId() {
            return orderId;
        }

        public Money getAmountPaid() {
            return amountPaid;
        }

        @Override
        public LocalDateTime getOccurredOn() {
            return occurredOn;
        }
    }

    public static class OrderCancelledEvent implements DomainEvent {
        private final String orderId;
        private final String reason;
        private final LocalDateTime occurredOn;

        public OrderCancelledEvent(String orderId, String reason) {
            this.orderId = orderId;
            this.reason = reason;
            this.occurredOn = LocalDateTime.now();
        }

        public String getOrderId() {
            return orderId;
        }

        public String getReason() {
            return reason;
        }

        @Override
        public LocalDateTime getOccurredOn() {
            return occurredOn;
        }
    }

    // -------------------------------------------------------------------------
    // TODO 2: RICH AGGREGATE ROOT (LỚP ORDER BẢO VỆ INVARIANTS)
    // -------------------------------------------------------------------------

    public enum OrderStatus {
        PENDING, PAID, SHIPPED, CANCELLED
    }

    public static class RichOrderItem {
        private final String productId;
        private final String productName;
        private int quantity;
        private final Money unitPrice;

        public RichOrderItem(String productId, String productName, int quantity, Money unitPrice) {
            if (quantity <= 0)
                throw new IllegalArgumentException("Quantity must be positive");
            this.productId = productId;
            this.productName = productName;
            this.quantity = quantity;
            this.unitPrice = unitPrice;
        }

        public String getProductId() {
            return productId;
        }

        public int getQuantity() {
            return quantity;
        }

        public Money getUnitPrice() {
            return unitPrice;
        }

        public void addQuantity(int extraQuantity) {
            if (extraQuantity <= 0)
                throw new IllegalArgumentException("Extra quantity must be positive");
            this.quantity += extraQuantity;
        }

        public Money calculateSubtotal() {
            return unitPrice.multiply(quantity);
        }
    }

    public static class RichOrder {
        private final String id;
        private final String customerName;
        private final Address shippingAddress;
        private OrderStatus status;
        private final List<RichOrderItem> items = new ArrayList<>();
        private Money totalAmount;
        private final List<DomainEvent> domainEvents = new ArrayList<>();

        public RichOrder(String id, String customerName, Address shippingAddress, Currency currency) {
            if (id == null || id.isEmpty())
                throw new IllegalArgumentException("Order ID required");
            if (customerName == null || customerName.isEmpty())
                throw new IllegalArgumentException("Customer name required");
            if (shippingAddress == null)
                throw new IllegalArgumentException("Shipping address required");

            this.id = id;
            this.customerName = customerName;
            this.shippingAddress = shippingAddress;
            this.status = OrderStatus.PENDING;
            this.totalAmount = new Money(BigDecimal.ZERO, currency);
        }

        // HÀM HÀNH VI NGHIỆP VỤ BẢO VỆ INVARIANTS (XÓA BỎ HOÀN TOÀN SETTERS CÔNG KHAI)

        public void addItem(String productId, String productName, int quantity, Money unitPrice) {
            // TODO 2.1: Kiểm tra nếu status khác PENDING thì KHÔNG cho thêm sản phẩm
            if (this.status != OrderStatus.PENDING) {
                throw new IllegalStateException("Cannot add items to non-pending order");
            }

            // Kiểm tra xem sản phẩm đã có trong đơn hàng chưa
            Optional<RichOrderItem> existingItem = items.stream()
                    .filter(item -> item.getProductId().equals(productId))
                    .findFirst();

            if (existingItem.isPresent()) {
                existingItem.get().addQuantity(quantity);
            } else {
                items.add(new RichOrderItem(productId, productName, quantity, unitPrice));
            }

            recalculateTotal();
        }

        public void pay(Money paymentAmount) {
            // TODO 2.2: Kiểm tra điều kiện thanh toán:
            // 1. Trạng thái phải là PENDING
            // 2. Số tiền thanh toán paymentAmount phải bằng đúng totalAmount
            // 3. Đổi trạng thái sang PAID
            // 4. Phát ra sự kiện OrderPaidEvent đính kèm vào domainEvents (TODO 3)

            if (this.status != OrderStatus.PENDING) {
                throw new IllegalStateException("Order is not in PENDING status");
            }
            if (!this.totalAmount.equals(paymentAmount)) {
                throw new IllegalArgumentException(
                        "Payment amount " + paymentAmount + " does not match order total " + totalAmount);
            }

            this.status = OrderStatus.PAID;
            this.domainEvents.add(new OrderPaidEvent(this.id, paymentAmount));
        }

        public void cancel(String reason) {
            // TODO 2.3: Kiểm tra nếu trạng thái là SHIPPED thì KHÔNG được hủy đơn.
            // Đổi trạng thái sang CANCELLED và phát ra OrderCancelledEvent.
            if (this.status == OrderStatus.SHIPPED) {
                throw new IllegalStateException("Cannot cancel an already shipped order");
            }

            this.status = OrderStatus.CANCELLED;
            this.domainEvents.add(new OrderCancelledEvent(this.id, reason));
        }

        private void recalculateTotal() {
            if (items.isEmpty())
                return;
            Currency curr = items.get(0).getUnitPrice().getCurrency();
            Money sum = new Money(BigDecimal.ZERO, curr);
            for (RichOrderItem item : items) {
                sum = sum.add(item.calculateSubtotal());
            }
            this.totalAmount = sum;
        }

        // Getters đọc dữ liệu an toàn
        public String getId() {
            return id;
        }

        public String getCustomerName() {
            return customerName;
        }

        public Address getShippingAddress() {
            return shippingAddress;
        }

        public OrderStatus getStatus() {
            return status;
        }

        public Money getTotalAmount() {
            return totalAmount;
        }

        public List<RichOrderItem> getItems() {
            return Collections.unmodifiableList(items);
        }

        public List<DomainEvent> getDomainEvents() {
            return Collections.unmodifiableList(domainEvents);
        }

        public void clearDomainEvents() {
            this.domainEvents.clear();
        }
    }

    // -------------------------------------------------------------------------
    // TODO 4: APPLICATION SERVICE (CHỈ ĐIỀU PHỐI, KHÔNG CHỨA DOMAIN LOGIC)
    // -------------------------------------------------------------------------

    public interface OrderRepository {
        RichOrder findById(String id);

        void save(RichOrder order);
    }

    public static class CheckoutApplicationService {
        private final OrderRepository orderRepository;

        public CheckoutApplicationService(OrderRepository orderRepository) {
            this.orderRepository = orderRepository;
        }

        public void processOrderPayment(String orderId, Money paymentAmount) {
            // TODO 4.1: Điền code Application Service tinh gọn
            // Step 1: Fetch Aggregate từ Repository
            RichOrder order = orderRepository.findById(orderId);
            if (order == null)
                throw new IllegalArgumentException("Order not found: " + orderId);

            // Step 2: Gọi phương thức nghiệp vụ trực tiếp trên Aggregate
            order.pay(paymentAmount);

            // Step 3: Save Aggregate trở lại Repository
            orderRepository.save(order);

            // Step 4: Dispatch/Clear Domain Events
            for (DomainEvent event : order.getDomainEvents()) {
                System.out.println(
                        "  [EVENT DISPATCHED] " + event.getClass().getSimpleName() + " at " + event.getOccurredOn());
            }
            order.clearDomainEvents();
        }
    }
}
