package com.adzinets.whiteboard_backend.model;

import java.util.List;

public record LoadMessage(List<LoadStroke> strokes) {
}
