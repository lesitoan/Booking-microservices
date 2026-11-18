package com.university.model;

public class Review {
    private String id;
    private String productId;
    private String reviewer;
    private int rating;
    private String comment;

    public Review() {}

    public Review(String id, String productId, String reviewer, int rating, String comment) {
        this.id = id;
        this.productId = productId;
        this.reviewer = reviewer;
        this.rating = rating;
        this.comment = comment;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getReviewer() { return reviewer; }
    public void setReviewer(String reviewer) { this.reviewer = reviewer; }
    public int getRating() { return rating; }
    public void setRating(int rating) { this.rating = rating; }
    public String getComment() { return comment; }
    public void setComment(String comment) { this.comment = comment; }
}
