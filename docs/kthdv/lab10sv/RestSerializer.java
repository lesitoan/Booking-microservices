package com.university.serializer;

import com.university.model.Product;
import com.university.model.Review;

import java.nio.charset.StandardCharsets;
import java.util.List;

public class RestSerializer {

    public static String toJson(List<Product> products) {
        StringBuilder sb = new StringBuilder();
        sb.append("[");
        for (int i = 0; i < products.size(); i++) {
            Product p = products.get(i);
            sb.append("{")
              .append("\"id\":\"").append(p.getId()).append("\",")
              .append("\"sku\":\"").append(p.getSku()).append("\",")
              .append("\"name\":\"").append(escapeJson(p.getName())).append("\",")
              .append("\"category\":\"").append(escapeJson(p.getCategory())).append("\",")
              .append("\"price\":").append(p.getPrice()).append(",")
              .append("\"stock\":").append(p.getStock()).append(",")
              .append("\"supplierId\":\"").append(p.getSupplierId()).append("\",")
              .append("\"reviews\":[");

            List<Review> reviews = p.getReviews();
            if (reviews != null) {
                for (int j = 0; j < reviews.size(); j++) {
                    Review r = reviews.get(j);
                    sb.append("{")
                      .append("\"id\":\"").append(r.getId()).append("\",")
                      .append("\"reviewer\":\"").append(escapeJson(r.getReviewer())).append("\",")
                      .append("\"rating\":").append(r.getRating()).append(",")
                      .append("\"comment\":\"").append(escapeJson(r.getComment())).append("\"")
                      .append("}");
                    if (j < reviews.size() - 1) sb.append(",");
                }
            }
            sb.append("]}");
            if (i < products.size() - 1) sb.append(",");
        }
        sb.append("]");
        return sb.toString();
    }

    public static int getByteSize(List<Product> products) {
        return toJson(products).getBytes(StandardCharsets.UTF_8).length;
    }

    private static String escapeJson(String input) {
        if (input == null) return "";
        return input.replace("\"", "\\\"");
    }
}
