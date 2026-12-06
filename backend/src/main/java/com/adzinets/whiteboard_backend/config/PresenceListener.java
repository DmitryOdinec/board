package com.adzinets.whiteboard_backend.config;

import com.adzinets.whiteboard_backend.model.ServerMessage;
import com.adzinets.whiteboard_backend.service.BoardState;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
@RequiredArgsConstructor
public class PresenceListener {

    private final BoardState state;
    private final SimpMessagingTemplate ws;

    @EventListener
    public void onDisconnect(SessionDisconnectEvent e) {
        SimpMessageHeaderAccessor h = SimpMessageHeaderAccessor.wrap(e.getMessage());
        ws.convertAndSend("/topic/board",
                new ServerMessage("presence", state.leave(h.getSessionId())));
    }
}
