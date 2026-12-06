package com.adzinets.whiteboard_backend.model;

import java.util.ArrayList;
import java.util.List;

public class StrokeState {

    public String id;
    public String role;
    public String color;
    public int width;
    public String tool;
    public List<Point> points = new ArrayList<>();
    public String text;

    public StrokeState(String id, String role,
                       String color, int width, String tool) {
        this.id = id;
        this.role = role;
        this.color = color;
        this.width = width;
        this.tool = tool;
    }
}
