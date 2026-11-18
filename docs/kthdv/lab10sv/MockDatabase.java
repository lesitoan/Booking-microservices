package com.university.db;

import com.university.model.Product;
import com.university.model.Review;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

public class MockDatabase {
    private static final AtomicInteger queryCounter = new AtomicInteger(0);
    private static final Map<String, Product> productTable = new LinkedHashMap<>();
    private static final Map<String, List<Review>> reviewTable = new LinkedHashMap<>();

    public static List<Product> generateProducts(int count) {
        productTable.clear();
        reviewTable.clear();
        queryCounter.set(0);

        List<Product> products = new ArrayList<>();
        for (int i = 1; i <= count; i++) {
            String pId = "PROD-" + String.format("%04d", i);
            Product p = new Product(
                pId,
                "SKU-" + (1000 + i),
                "Laptop OmniBook Enterprise v" + i,
                "Electronics",
                899.99 + (i % 50) * 10.0,
                150 + (i % 20),
                "SUPP-" + (100 + (i % 5))
            );

            List<Review> reviews = new ArrayList<>();
            for (int j = 1; j <= 5; j++) {
                Review r = new Review(
                    "REV-" + pId + "-" + j,
                    pId,
                    "User_" + (j * 10 + i % 7),
                    4 + (j % 2),
                    "San pham dung tot, hieu nang cao va giao hang nhanh."
                );
                reviews.add(r);
            }
            p.setReviews(reviews);
            productTable.put(pId, p);
            reviewTable.put(pId, reviews);
            products.add(p);
        }
        return products;
    }

    public List<Product> fetchProducts() {
        queryCounter.incrementAndGet(); // Query 1: SELECT * FROM products
        return new ArrayList<>(productTable.values());
    }

    public List<Review> fetchReviewsByProductId(String productId) {
        queryCounter.incrementAndGet(); // Query N: SELECT * FROM reviews WHERE product_id = ? (Gây N+1 Query)
        return reviewTable.getOrDefault(productId, Collections.emptyList());
    }

    public Map<String, List<Review>> fetchReviewsForProductIdsBatch(List<String> productIds) {
        queryCounter.incrementAndGet(); // Single Batch Query: SELECT * FROM reviews WHERE product_id IN (...)
        Map<String, List<Review>> result = new HashMap<>();
        for (String id : productIds) {
            result.put(id, reviewTable.getOrDefault(id, Collections.emptyList()));
        }
        return result;
    }

    public static int getQueryCount() {
        return queryCounter.get();
    }

    public static void resetQueryCounter() {
        queryCounter.set(0);
    }
}
