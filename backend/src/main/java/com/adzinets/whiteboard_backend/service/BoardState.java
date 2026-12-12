package com.adzinets.whiteboard_backend.service;

import com.adzinets.whiteboard_backend.model.*;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
public class BoardState {

    // kind: add | remove | replace; added/removed описывают изменение множества штрихов
    public record Batch(String kind, List<StrokeState> added, List<StrokeState> removed) {
    }

    private final Map<String, StrokeState> strokes = new LinkedHashMap<>();
    private final Deque<Batch> undo = new ArrayDeque<>();
    private final Deque<Batch> redo = new ArrayDeque<>();
    private final Map<String, Participant> participants = new LinkedHashMap<>();

    public static boolean isShape(String t) {
        return "line".equals(t) || "dashLine".equals(t) || "rect".equals(t) || "ellipse".equals(t)
                || "triangle".equals(t) || "parallelogram".equals(t)
                || "box".equals(t) || "cylinder".equals(t) || "cone".equals(t)
                || "pyramid".equals(t) || "sphere".equals(t)
                || "triPyramid".equals(t) || "hexPyramid".equals(t)
                || "obliqueCone".equals(t) || "obliqueBox".equals(t)
                || "obliqueCylinder".equals(t) || "obliquePyramid".equals(t);
    }

    public synchronized void add(DrawMessage message) {
        StrokeState s = strokes.get(message.strokeId());
        if(s == null) {
            s = new StrokeState(message.strokeId(), message.role(),
                    message.color(), message.width(), message.tool());
            s.text = message.text();
            if("label".equals(message.tool())
                    && strokes.containsKey(message.strokeId())) {
                return;
            }
            strokes.put(s.id, s);
        }
        if(isShape(message.tool())) {
            s.points = new ArrayList<>(message.points());
        } else {
            s.points.addAll(message.points());
        }
    }

    public synchronized void end(String id) {
        StrokeState s = strokes.get(id);
        if(s != null) {
            undo.push(new Batch("add", List.of(s), List.of()));
            redo.clear();
        }
    }

    public synchronized void undo() {
        Batch b = undo.poll();
        if(b == null) {
            return;
        }
        b.added().forEach(s -> strokes.remove(s.id));
        b.removed().forEach(s -> strokes.put(s.id, s));
        redo.push(b);
    }

    public synchronized void redo() {
        Batch b = redo.poll();
        if(b == null) {
            return;
        }
        b.added().forEach(s -> strokes.put(s.id, s));
        b.removed().forEach(s -> strokes.remove(s.id));
        undo.push(b);
    }

    public synchronized void clear() {
        if(!strokes.isEmpty()) {
            undo.push(new Batch("remove", List.of(), new ArrayList<>(strokes.values())));
            redo.clear();
            strokes.clear();
        }
    }

    public synchronized void load(List<LoadStroke> list) {
        Map<String, StrokeState> next = new LinkedHashMap<>();
        if(list != null) {
            for(LoadStroke ls : list) {
                if(ls == null || ls.id() == null || next.containsKey(ls.id())) {
                    continue;
                }
                StrokeState s = new StrokeState(ls.id(), ls.role(), ls.color(), ls.width(), ls.tool());
                s.text = ls.text();
                if(ls.points() != null) {
                    s.points.addAll(ls.points());
                }
                next.put(s.id, s);
            }
        }
        List<StrokeState> old = new ArrayList<>(strokes.values());
        strokes.clear();
        strokes.putAll(next);
        undo.push(new Batch("replace", new ArrayList<>(next.values()), old));
        redo.clear();
    }

    public synchronized List<StrokeState> snapshot() {
        return new ArrayList<>(strokes.values());
    }

    public synchronized HistoryState history() {
        return new HistoryState(!undo.isEmpty(), !redo.isEmpty());
    }

    public synchronized List<Participant> presence() {
        return new ArrayList<>(participants.values());
    }

    public synchronized List<Participant> join(String sid, String name, String role) {
        participants.put(sid, new Participant(sid, name, role));
        return presence();
    }

    public synchronized List<Participant> leave(String sid) {
        participants.remove(sid);
        return presence();
    }
}
