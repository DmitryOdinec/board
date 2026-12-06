package com.adzinets.whiteboard_backend.model;

import java.util.List;

public record DrawMessage(String strokeId, String role, String color,
                          int width, String tool, List<Point> points, String text) {
}
