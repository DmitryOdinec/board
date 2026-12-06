package com.adzinets.whiteboard_backend.model;

import java.util.List;

public record LoadStroke(String id, String role, String color,
                         int width, String tool, List<Point> points, String text) {
}
