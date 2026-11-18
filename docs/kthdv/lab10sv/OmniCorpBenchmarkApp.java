package com.university;

import com.university.db.MockDatabase;
import com.university.engine.GraphQLDataFetcherEngine;
import com.university.engine.GrpcBinaryStreamProcessor;
import com.university.model.Product;
import com.university.serializer.GrpcSerializer;
import com.university.serializer.RestSerializer;

import java.nio.charset.StandardCharsets;
import java.util.*;

public class OmniCorpBenchmarkApp {

    public static String studentId = "20260001";
    public static int seed = 0;

    public static void main(String[] args) {
        for (String arg : args) {
            if (arg.startsWith("--student.id=")) {
                studentId = arg.substring("--student.id=".length()).trim();
            }
        }
        seed = Math.abs(studentId.hashCode()) % 4;

        System.out.println("==========================================================================");
        System.out.println("   OMNICORP BENCHMARK ENGINE v3.0 - PURE JAVA 8 SE ANTI-AI LAB");
        System.out.println("==========================================================================");
        System.out.println(" [+] Ma so Sinh vien (MSSV) : " + studentId);
        System.out.println(" [+] Seed Chan doan Loi     : " + seed);
        System.out.println("==========================================================================\n");

        MockDatabase db = new MockDatabase();
        List<Product> products = MockDatabase.generateProducts(1000);

        System.out.println(">>> DANG CHAY CHUONG TRINH BENCHMARK DO DAC TELEMETRY 1.000 ITEMS <<<\n");

        // --- 1. RESTful API (JSON Tho) ---
        MockDatabase.resetQueryCounter();
        long startRest = System.nanoTime();
        List<Product> restList = db.fetchProducts();
        String restJson = RestSerializer.toJson(restList);
        byte[] restBytes = restJson.getBytes(StandardCharsets.UTF_8);
        long restTimeMs = (System.nanoTime() - startRest) / 1_000_000;
        int restQueries = MockDatabase.getQueryCount();

        // --- 2. GraphQL Sparse Query (Chi lay: id, name, price) ---
        MockDatabase.resetQueryCounter();
        GraphQLDataFetcherEngine gqlEngine = new GraphQLDataFetcherEngine();
        long startGqlSparse = System.nanoTime();
        List<Product> gqlSparseList = db.fetchProducts();
        Set<String> sparseFields = new HashSet<>(Arrays.asList("id", "name", "price"));
        List<Map<String, Object>> gqlSparseResponse = new ArrayList<>();
        for (Product p : gqlSparseList) {
            gqlSparseResponse.add(gqlEngine.applySelectionSet(p, sparseFields));
        }
        byte[] gqlSparseBytes = gqlSparseResponse.toString().getBytes(StandardCharsets.UTF_8);
        long gqlSparseTimeMs = (System.nanoTime() - startGqlSparse) / 1_000_000;
        int gqlSparseQueries = MockDatabase.getQueryCount();

        // --- 3. GraphQL Full Query (Chua toi uu - Su co N+1 Query) ---
        MockDatabase.resetQueryCounter();
        long startGqlN1 = System.nanoTime();
        List<Product> gqlN1List = db.fetchProducts();
        for (Product p : gqlN1List) {
            db.fetchReviewsByProductId(p.getId()); // N Queries (1.000) -> Tong 1.001 Queries!
        }
        byte[] gqlN1Bytes = restBytes;
        long gqlN1TimeMs = (System.nanoTime() - startGqlN1) / 1_000_000;
        int gqlN1Queries = MockDatabase.getQueryCount();

        // --- 4. GraphQL Full Query + DataLoader Batching ---
        MockDatabase.resetQueryCounter();
        long startGqlBatch = System.nanoTime();
        List<Product> gqlBatchList = db.fetchProducts();
        List<String> allPIds = new ArrayList<>();
        for (Product p : gqlBatchList) allPIds.add(p.getId());
        gqlEngine.batchFetchReviews(allPIds, db); // 1 Batch Query -> Tong 2 Queries!
        byte[] gqlBatchBytes = restBytes;
        long gqlBatchTimeMs = (System.nanoTime() - startGqlBatch) / 1_000_000;
        int gqlBatchQueries = MockDatabase.getQueryCount();

        // --- 5. gRPC Protobuf Binary Stream ---
        MockDatabase.resetQueryCounter();
        GrpcBinaryStreamProcessor grpcEngine = new GrpcBinaryStreamProcessor();
        long startGrpc = System.nanoTime();
        List<Product> grpcList = db.fetchProducts();
        byte[] grpcBytes = GrpcSerializer.serialize(grpcList);
        long grpcTimeMs = (System.nanoTime() - startGrpc) / 1_000_000;
        int grpcQueries = MockDatabase.getQueryCount();

        // IN BANG ASCII
        System.out.println("+------------------------------------------+-----------------+------------------+------------------+");
        System.out.println("| Cong nghe API & Kich ban Truyen tai      | Payload Size    | Latency (ms)     | DB Query Count   |");
        System.out.println("+------------------------------------------+-----------------+------------------+------------------+");
        System.out.printf("| 1. RESTful API (JSON Tho)                | %12d B | %13d ms | %16d |\n", restBytes.length, restTimeMs, restQueries);
        System.out.printf("| 2. GraphQL Sparse Query (3 Fields)       | %12d B | %13d ms | %16d |\n", gqlSparseBytes.length, gqlSparseTimeMs, gqlSparseQueries);
        System.out.printf("| 3. GraphQL Full (Unoptimized N+1 Bug)    | %12d B | %13d ms | %16d |\n", gqlN1Bytes.length, gqlN1TimeMs, gqlN1Queries);
        System.out.printf("| 4. GraphQL Full + DataLoader Batching    | %12d B | %13d ms | %16d |\n", gqlBatchBytes.length, gqlBatchTimeMs, gqlBatchQueries);
        System.out.printf("| 5. gRPC Protobuf Binary Stream (HTTP/2)  | %12d B | %13d ms | %16d |\n", grpcBytes.length, grpcTimeMs, grpcQueries);
        System.out.println("+------------------------------------------+-----------------+------------------+------------------+");
    }
}
