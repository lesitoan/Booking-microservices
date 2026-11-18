package com.university.serializer;

import com.university.model.Product;
import com.university.model.Review;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

public class GrpcSerializer {

    public static byte[] serialize(List<Product> products) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            for (Product p : products) {
                byte[] productBytes = serializeSingleProduct(p);
                writeTag(out, 1, 2); // Field 1, Wire Type 2
                writeVarint(out, productBytes.length);
                out.write(productBytes);
            }
        } catch (IOException e) {
            e.printStackTrace();
        }
        return out.toByteArray();
    }

    public static int getByteSize(List<Product> products) {
        return serialize(products).length;
    }

    private static byte[] serializeSingleProduct(Product p) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();

        writeStringField(out, 1, p.getId());
        writeStringField(out, 2, p.getSku());
        writeStringField(out, 3, p.getName());
        writeStringField(out, 4, p.getCategory());

        // Field 5: price (Wire Type 1 = 64-bit)
        writeTag(out, 5, 1);
        long priceBits = Double.doubleToLongBits(p.getPrice());
        for (int i = 0; i < 8; i++) {
            out.write((int) (priceBits & 0xFF));
            priceBits >>= 8;
        }

        // Field 6: stock (Wire Type 0 = Varint)
        writeTag(out, 6, 0);
        writeVarint(out, p.getStock());

        writeStringField(out, 7, p.getSupplierId());

        // Field 8: repeated Review reviews
        if (p.getReviews() != null) {
            for (Review r : p.getReviews()) {
                byte[] reviewBytes = serializeSingleReview(r);
                writeTag(out, 8, 2);
                writeVarint(out, reviewBytes.length);
                out.write(reviewBytes);
            }
        }

        return out.toByteArray();
    }

    private static byte[] serializeSingleReview(Review r) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        writeStringField(out, 1, r.getId());
        writeStringField(out, 2, r.getReviewer());
        writeTag(out, 3, 0);
        writeVarint(out, r.getRating());
        writeStringField(out, 4, r.getComment());
        return out.toByteArray();
    }

    private static void writeStringField(ByteArrayOutputStream out, int fieldNumber, String value) throws IOException {
        if (value == null) return;
        byte[] strBytes = value.getBytes(StandardCharsets.UTF_8);
        writeTag(out, fieldNumber, 2);
        writeVarint(out, strBytes.length);
        out.write(strBytes);
    }

    private static void writeTag(ByteArrayOutputStream out, int fieldNumber, int wireType) {
        writeVarint(out, (fieldNumber << 3) | wireType);
    }

    private static void writeVarint(ByteArrayOutputStream out, long value) {
        while ((value & ~0x7FL) != 0) {
            out.write((int) ((value & 0x7F) | 0x80));
            value >>>= 7;
        }
        out.write((int) (value & 0x7F));
    }
}
