import java.util.*;

// ============================================================================
// 1. CREATIONAL PATTERNS: Builder & Factory Method
// ============================================================================
class Order {
    private final String orderId;
    private final String customerId;
    private final List<String> items;
    private final double basePrice;

    private Order(OrderBuilder builder) {
        this.orderId = builder.orderId;
        this.customerId = builder.customerId;
        this.items = builder.items;
        this.basePrice = builder.basePrice;
    }

    public String getOrderId() {
        return orderId;
    }

    public String getCustomerId() {
        return customerId;
    }

    public List<String> getItems() {
        return items;
    }

    public double getBasePrice() {
        return basePrice;
    }

    public static class OrderBuilder {
        private String orderId;
        private String customerId;
        private List<String> items = new ArrayList<>();
        private double basePrice = 0.0;

        public OrderBuilder setOrderId(String orderId) {
            this.orderId = orderId;
            return this;
        }

        public OrderBuilder setCustomerId(String customerId) {
            this.customerId = customerId;
            return this;
        }

        public OrderBuilder addItem(String itemName, double price) {
            this.items.add(itemName);
            this.basePrice += price;
            return this;
        }

        public Order build() {

            if (orderId == null || orderId.trim().isEmpty()) {
                throw new IllegalArgumentException("Order ID cannot be empty!");
            }
            if (customerId == null || customerId.trim().isEmpty()) {
                throw new IllegalArgumentException("Customer ID cannot be empty!");
            }
            if (items.isEmpty()) {
                throw new IllegalStateException("Order must contain at least one item!");
            }
            return new Order(this);
        }
    }
}

interface PaymentProcessor {
    boolean processPayment(double amount);
}

// Legacy SDK
class ExternalMoMoSDK {
    public boolean sendMoMoPayment(String momoPhone, double amountInVnd) {
        System.out.println("  [MoMo API] Charged " + amountInVnd + " VND via phone: " + momoPhone);
        return true;
    }
}

class MoMoPaymentAdapter implements PaymentProcessor {
    private ExternalMoMoSDK moMoSDK;
    private String userPhone;

    public MoMoPaymentAdapter(ExternalMoMoSDK moMoSDK, String userPhone) {
        this.moMoSDK = moMoSDK;
        this.userPhone = userPhone;
    }

    @Override
    public boolean processPayment(double amount) {
        return moMoSDK.sendMoMoPayment(userPhone, amount);
    }
}

class CreditCardProcessor implements PaymentProcessor {
    private String cardNumber;

    public CreditCardProcessor(String cardNumber) {
        this.cardNumber = cardNumber;
    }

    @Override
    public boolean processPayment(double amount) {
        System.out.println("  [Credit Card API] Charged " + amount + " VND to card: " + cardNumber);
        return true;
    }
}

class PaymentProcessorFactory {
    public static PaymentProcessor createProcessor(String type, String accountDetail) {
        if ("CREDIT_CARD".equalsIgnoreCase(type)) {
            return new CreditCardProcessor(accountDetail);
        } else if ("MOMO".equalsIgnoreCase(type)) {
            return new MoMoPaymentAdapter(new ExternalMoMoSDK(), accountDetail);
        }
        throw new IllegalArgumentException("Unsupported payment type: " + type);
    }
}

// ============================================================================
// 2. STRUCTURAL PATTERNS: Decorator
// ============================================================================

interface PriceCalculator {
    double calculatePrice(Order order);
}

class BasePriceCalculator implements PriceCalculator {
    @Override
    public double calculatePrice(Order order) {
        return order.getBasePrice();
    }
}

abstract class PriceDecorator implements PriceCalculator {
    protected PriceCalculator wrappedCalculator;

    public PriceDecorator(PriceCalculator calculator) {
        this.wrappedCalculator = calculator;
    }
}

class VatTaxDecorator extends PriceDecorator {
    public VatTaxDecorator(PriceCalculator calculator) {
        super(calculator);
    }

    @Override
    public double calculatePrice(Order order) {
        double currentPrice = wrappedCalculator.calculatePrice(order);
        return currentPrice * 1.10;
    }
}

class CouponDiscountDecorator extends PriceDecorator {
    private double discountAmount;

    public CouponDiscountDecorator(PriceCalculator calculator, double discountAmount) {
        super(calculator);
        this.discountAmount = discountAmount;
    }

    @Override
    public double calculatePrice(Order order) {
        double currentPrice = wrappedCalculator.calculatePrice(order);
        return Math.max(0, currentPrice - discountAmount);
    }
}

// ============================================================================
// 3. BEHAVIORAL PATTERNS: Strategy, Observer & Chain of Responsibility
// ============================================================================

interface ShippingStrategy {
    double calculateShippingFee(double weightKg);
}

class StandardShippingStrategy implements ShippingStrategy {
    @Override
    public double calculateShippingFee(double weightKg) {
        return weightKg * 10000; // 10.000 VND / kg
    }
}

class ExpressShippingStrategy implements ShippingStrategy {
    @Override
    public double calculateShippingFee(double weightKg) {
        return weightKg * 25000; // 25.000 VND / kg
    }
}

interface OrderObserver {
    void onOrderStatusChanged(String orderId, String newStatus);
}

class EmailNotificationObserver implements OrderObserver {
    @Override
    public void onOrderStatusChanged(String orderId, String newStatus) {
        System.out.println("  [NOTIFICATION - EMAIL] Order " + orderId + " -> Status: " + newStatus);
    }
}

class SmsNotificationObserver implements OrderObserver {
    @Override
    public void onOrderStatusChanged(String orderId, String newStatus) {
        System.out.println("  [NOTIFICATION - SMS] Send SMS for Order " + orderId + " -> Status: " + newStatus);
    }
}

class OrderPublisher {
    private List<OrderObserver> observers = new ArrayList<>();

    public void subscribe(OrderObserver observer) {
        observers.add(observer);
    }

    public void notifyObservers(String orderId, String newStatus) {
        for (OrderObserver observer : observers) {
            observer.onOrderStatusChanged(orderId, newStatus);
        }
    }
}

abstract class PaymentValidationHandler {
    protected PaymentValidationHandler nextHandler;

    public PaymentValidationHandler setNext(PaymentValidationHandler nextHandler) {
        this.nextHandler = nextHandler;
        return nextHandler;
    }

    public abstract boolean handle(Order order, double amount);

    protected boolean checkNext(Order order, double amount) {
        if (nextHandler == null)
            return true;
        return nextHandler.handle(order, amount);
    }
}

class AmountLimitValidationHandler extends PaymentValidationHandler {
    private double maxLimit;

    public AmountLimitValidationHandler(double maxLimit) {
        this.maxLimit = maxLimit;
    }

    @Override
    public boolean handle(Order order, double amount) {
        if (amount > maxLimit) {
            System.out.println("  [VALIDATION ERROR] Amount " + amount + " exceeds limit " + maxLimit);
            return false;
        }
        System.out.println("  [VALIDATION PASSED] Amount limit check OK.");
        return checkNext(order, amount);
    }
}

// ============================================================================
// 4. FACADE PATTERN
// ============================================================================

class OrderECommerceFacade {
    private OrderPublisher publisher = new OrderPublisher();

    public OrderECommerceFacade() {
        publisher.subscribe(new EmailNotificationObserver());
        publisher.subscribe(new SmsNotificationObserver());
    }

    public void placeOrder(Order order, String paymentType, String accountDetail,
            ShippingStrategy shippingStrategy, double couponDiscount) {
        System.out.println("\n==================================================");
        System.out.println("START PROCESSING ORDER: " + order.getOrderId());
        System.out.println("==================================================");

        PriceCalculator calculator = new CouponDiscountDecorator(
                new VatTaxDecorator(new BasePriceCalculator()), couponDiscount);

        double itemsPriceWithTaxAndDiscount = calculator.calculatePrice(order);
        double shippingFee = shippingStrategy.calculateShippingFee(2.5); // 2.5 kg
        double finalTotal = itemsPriceWithTaxAndDiscount + shippingFee;

        System.out.println("1. Base Price: " + order.getBasePrice() + " VND");
        System.out.println("2. Final Price (incl. VAT, Coupon, Shipping): " + finalTotal + " VND");

        PaymentValidationHandler validationChain = new AmountLimitValidationHandler(50000000);
        if (!validationChain.handle(order, finalTotal)) {
            publisher.notifyObservers(order.getOrderId(), "REJECTED_LIMIT_EXCEEDED");
            return;
        }

        PaymentProcessor processor = PaymentProcessorFactory.createProcessor(paymentType, accountDetail);
        boolean isSuccess = processor.processPayment(finalTotal);

        if (isSuccess) {
            publisher.notifyObservers(order.getOrderId(), "ORDER_COMPLETED");
        } else {
            publisher.notifyObservers(order.getOrderId(), "PAYMENT_FAILED");
        }
    }
}

public class DesignPatternsLabStarter {
    public static void main(String[] args) {
        Order myOrder = new Order.OrderBuilder()
                .setOrderId("ORD-2026-9988")
                .setCustomerId("CUST-8899")
                .addItem("Laptop Dell XPS 15", 25000000)
                .addItem("Wireless Mouse", 500000)
                .build();

        OrderECommerceFacade facade = new OrderECommerceFacade();
        facade.placeOrder(myOrder, "MOMO", "0909123456", new ExpressShippingStrategy(), 200000);
    }
}
