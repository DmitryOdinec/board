package com.adzinets.whiteboard_backend.controller;

import com.adzinets.whiteboard_backend.model.*;
import com.adzinets.whiteboard_backend.service.BoardState;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.util.Map;

@Controller
@RequiredArgsConstructor
public class BoardController {

    private final BoardState state;
    private final SimpMessagingTemplate ws;

    private void send(String type, Object payload) {
        ws.convertAndSend("/topic/board", new ServerMessage(type, payload));
    }

    @MessageMapping("/join")
    public void join(@Payload JoinMessage m, SimpMessageHeaderAccessor h) {
        send("presence", state.join(h.getSessionId(), m.name(), m.role()));
    }

    @MessageMapping("/draw")
    public void draw(DrawMessage message) {
        state.add(message);
        //return new ServerMessage("stroke", message);
        send("stroke", message);
    }

    @MessageMapping("/end")
    public void end(@Payload EndMessage m) {
        state.end(m.strokeId());
        send("history", state.history());
    }

    @MessageMapping("/undo")
    public void undo() {
        state.undo();
        send("snapshot", state.snapshot());
        send("history", state.history());
    }

    @MessageMapping("/redo")
    public void redo() {
        state.redo();
        send("snapshot", state.snapshot());
        send("history", state.history());
    }

    @MessageMapping("/clear")
    public void clear() {
        state.clear();
        send("snapshot", state.snapshot());
        send("history", state.history());
    }

    @MessageMapping("/load")
    public void load(@Payload LoadMessage m) {
        try {
            state.load(m.strokes());
            send("snapshot", state.snapshot());
            send("history", state.history());
        } catch(Exception ex) {
            System.err.println("\n [x] load file::" + ex);
        }
    }

    @MessageMapping("/sync")
    public void sync() {
        send("snapshot", state.snapshot());
        send("history", state.history());
        send("presence", state.presence());
    }

    @MessageMapping("/focus")
    public void focus(@Payload Map<String, Object> payload) {
        ws.convertAndSend("/topic/board", Map.of("type", "focus", "payload", payload));
    }

    @MessageMapping("/tutorview")
    public void tutorView(@Payload Map<String, Object> payload) {
        ws.convertAndSend("/topic/board", Map.of("type", "tutorview", "payload", payload));
    }
}
