package com.university.model;

import java.util.ArrayList;
import java.util.List;

public class Product {
    private String id;
    private String sku;
    private String name;
    private String category;
    private double price;
    private int stock;
    private String supplierId;
    private List<Review> reviews;

    public Product() {
        this.reviews = new ArrayList<>();
    }

    public Product(String id, String sku, String name, String category, double price, int stock, String supplierId) {
        this.id = id;
        this.sku = sku;
        this.name = name;
        this.category = category;
        this.price = price;
        this.stock = stock;
        this.supplierId = supplierId;
        this.reviews = new ArrayList<>();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public double getPrice() { return price; }
    public void setPrice(double price) { this.price = price; }
    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public List<Review> getReviews() { return reviews; }
    public void setReviews(List<Review> reviews) { this.reviews = reviews; }
}
