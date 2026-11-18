package com.university.engine;

import com.university.db.MockDatabase;
import com.university.model.Product;
import com.university.model.Review;

import java.util.*;

public class GraphQLDataFetcherEngine {

    /**
     * TODO 1: LỌC SELECTION SET (TRIỆT TIÊU OVER-FETCHING)
     */
    public Map<String, Object> applySelectionSet(Product product, Set<String> selectedFields) {
        Map<String, Object> resultMap = new LinkedHashMap<>();

        if (selectedFields.contains("id")) {
            resultMap.put("id", product.getId());
        }
        if (selectedFields.contains("name")) {
            resultMap.put("name", product.getName());
        }
        if (selectedFields.contains("price")) {
            resultMap.put("price", product.getPrice());
        }
        // >>> SINH VIÊN HOÀN THIỆN LỰA CHỌN CÁC TRƯỜNG CÒN LẠI TẠI ĐÂY <<<

        return resultMap;
    }

    /**
     * DATALOADER BATCHING (TRIỆT TIÊU SỰ CỐ N+1 QUERY)
     */
    public Map<String, List<Review>> batchFetchReviews(List<String> productIds, MockDatabase db) {
        return db.fetchReviewsForProductIdsBatch(productIds);
    }
}
