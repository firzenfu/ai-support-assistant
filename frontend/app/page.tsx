"use client";

import { FormEvent, useEffect, useState } from "react";

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
};

type Conversation = {
  id: number;
  title: string;
  messages?: Message[];
};

type Ticket = {
  id: number;
  title: string;
  description: string;
  status: "Open" | "In Progress" | "Resolved";
};

type DemoState = {
  conversations: Conversation[];
  tickets: Ticket[];
};

const STORAGE_KEY = "ai-support-assistant:demo-state";
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

function getDemoResponse(message: string) {
  const normalized = message.toLowerCase();

  if (/burning|smoke|spark|electrical|create (a )?ticket|human support|technician/.test(normalized)) {
    return {
      reply: "Stop using the device and disconnect power only if it is safe to do so. I created a support ticket so a technician can review the issue. Do not reopen or power on equipment that smells burnt, smokes, or sparks.",
      ticket: true,
      title: "Safety-related hardware issue",
    };
  }

  if (/wi-?fi|wireless|internet|router/.test(normalized)) {
    return {
      reply: "Try these steps in order:\n\n1. Confirm WiFi is enabled and airplane mode is off.\n2. Disconnect from the network, then reconnect.\n3. Restart your computer and router.\n4. Test another device on the same network.\n\nIf other devices work, tell me which operating system you use and whether you see an error message.",
      ticket: false,
    };
  }

  if (/black screen|blank screen|display|monitor/.test(normalized)) {
    return {
      reply: "First, confirm the monitor has power and the display cable is firmly connected. Increase brightness, disconnect extra monitors, and restart the computer. If you hear startup sounds but still see nothing, try another cable or display port. Tell me whether the manufacturer logo appears during startup.",
      ticket: false,
    };
  }

  if (/printer|printing|paper jam|offline/.test(normalized)) {
    return {
      reply: "Check that the printer is powered on, has paper, and shows no warning lights. Clear the print queue, confirm the correct printer is selected, then restart both the printer and computer. If it still shows offline, reconnect its USB cable or WiFi connection.",
      ticket: false,
    };
  }

  if (/password|sign in|login|locked out/.test(normalized)) {
    return {
      reply: "Check Caps Lock and verify that you are using the correct account. Use the official password-reset option rather than sharing your password. If this is a work account and reset fails, contact your administrator.",
      ticket: false,
    };
  }

  return {
    reply: "I can help narrow that down. Please tell me what device and operating system you use, what you expected to happen, what happened instead, and any exact error message you can see.",
    ticket: false,
  };
}

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!DEMO_MODE) {
      void loadConversations();
      void loadTickets();
      return;
    }

    const hydrationTimer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const state = JSON.parse(saved) as DemoState;
          setConversations(state.conversations ?? []);
          setTickets(state.tickets ?? []);
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      } finally {
        setReady(true);
      }
    }, 0);

    return () => window.clearTimeout(hydrationTimer);
  }, []);

  useEffect(() => {
    if (!DEMO_MODE || !ready) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ conversations, tickets }));
  }, [conversations, tickets, ready]);

  async function loadConversations() {
    try {
      const response = await fetch(`${API_URL}/conversations`);
      if (!response.ok) throw new Error("Failed to load conversations");
      setConversations(await response.json() as Conversation[]);
    } catch (error) {
      console.error(error);
    }
  }

  async function loadTickets() {
    try {
      const response = await fetch(`${API_URL}/tickets`);
      if (!response.ok) throw new Error("Failed to load tickets");
      setTickets(await response.json() as Ticket[]);
    } catch (error) {
      console.error(error);
    }
  }

  async function openConversation(id: number) {
    if (!DEMO_MODE) {
      try {
        const response = await fetch(`${API_URL}/conversations/${id}`);
        if (!response.ok) throw new Error("Failed to load conversation");
        const conversation = await response.json() as Conversation;
        setConversationId(conversation.id);
        setMessages(conversation.messages ?? []);
      } catch (error) {
        console.error(error);
      }
      return;
    }

    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) return;
    setConversationId(id);
    setMessages(conversation.messages ?? []);
  }

  function newChat() {
    setConversationId(null);
    setMessages([]);
    setInput("");
  }

  async function updateTicketStatus(ticketId: number, status: Ticket["status"]) {
    if (!DEMO_MODE) {
      try {
        const response = await fetch(`${API_URL}/tickets/${ticketId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!response.ok) throw new Error("Failed to update ticket");
        const updatedTicket = await response.json() as Ticket;
        setTickets((previous) => previous.map((ticket) => (
          ticket.id === ticketId ? updatedTicket : ticket
        )));
      } catch (error) {
        console.error(error);
      }
      return;
    }

    setTickets((previous) => previous.map((ticket) => (
      ticket.id === ticketId ? { ...ticket, status } : ticket
    )));
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const userMessage: Message = { id: Date.now(), role: "user", content: text };
    const currentMessages = [...messages, userMessage];
    setMessages(currentMessages);
    setInput("");
    setLoading(true);

    if (!DEMO_MODE) {
      try {
        const response = await fetch(`${API_URL}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, conversation_id: conversationId }),
        });
        if (!response.ok) throw new Error("Failed to communicate with AI");
        const data = await response.json() as {
          conversation_id: number;
          ai_response: string;
        };
        setMessages((previous) => [...previous, {
          id: Date.now() + 1,
          role: "assistant",
          content: data.ai_response,
        }]);
        if (conversationId === null) {
          setConversationId(data.conversation_id);
          await loadConversations();
        }
        await loadTickets();
      } catch (error) {
        console.error(error);
        setMessages((previous) => [...previous, {
          id: Date.now() + 1,
          role: "assistant",
          content: "Sorry, I could not connect to the AI support service.",
        }]);
      } finally {
        setLoading(false);
      }
      return;
    }

    await new Promise((resolve) => window.setTimeout(resolve, 650));

    const result = getDemoResponse(text);
    const assistantMessage: Message = {
      id: Date.now() + 1,
      role: "assistant",
      content: result.reply,
    };
    const updatedMessages = [...currentMessages, assistantMessage];
    const activeId = conversationId ?? Date.now() + 2;
    const title = text.length > 42 ? `${text.slice(0, 42)}…` : text;

    setConversationId(activeId);
    setMessages(updatedMessages);
    setConversations((previous) => {
      const existing = previous.some((conversation) => conversation.id === activeId);
      if (existing) {
        return previous.map((conversation) => (
          conversation.id === activeId
            ? { ...conversation, messages: updatedMessages }
            : conversation
        ));
      }
      return [{ id: activeId, title, messages: updatedMessages }, ...previous];
    });

    if (result.ticket) {
      setTickets((previous) => [{
        id: previous.reduce((largest, ticket) => Math.max(largest, ticket.id), 0) + 1,
        title: result.title ?? "Technical support request",
        description: text,
        status: "Open",
      }, ...previous]);
    }

    setLoading(false);
  }

  function getStatusClass(status: Ticket["status"]) {
    if (status === "Resolved") return "ticket-status resolved";
    if (status === "In Progress") return "ticket-status progress";
    return "ticket-status open";
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">AI</div>
          <div><h1>AI Support</h1><p>IT Help Desk</p></div>
        </div>
        <button className="new-chat-button" onClick={newChat}>+ New Chat</button>
        <div className="section-heading">Conversations</div>
        <div className="conversation-list">
          {conversations.length === 0 && <p className="empty-text">No conversations yet.</p>}
          {conversations.map((conversation) => (
            <button
              key={conversation.id}
              className={conversationId === conversation.id ? "conversation active" : "conversation"}
              onClick={() => openConversation(conversation.id)}
            >
              <span className="conversation-icon" aria-hidden="true">›</span>
              <span className="conversation-title">{conversation.title}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="chat-section">
        <header className="chat-header">
          <div><h2>AI Support Assistant</h2><p>{DEMO_MODE ? "Interactive troubleshooting demo" : "Intelligent technical support"}</p></div>
          <div className="status"><span className="status-dot" />{DEMO_MODE ? "Safe demo" : "AI online"}</div>
        </header>

        <div className="messages" aria-live="polite">
          {messages.length === 0 && (
            <div className="welcome">
              <div className="welcome-icon">AI</div>
              <h2>How can I help you today?</h2>
              <p>{DEMO_MODE
                ? "Try a common IT problem. This public demo uses guided responses and never sends your message to an AI service."
                : "Describe your computer, network, software, or other IT problem."}</p>
              <div className="examples">
                <button onClick={() => setInput("My WiFi is not working.")}>WiFi is not working</button>
                <button onClick={() => setInput("My computer turns on but the screen is black.")}>Screen is black</button>
                <button onClick={() => setInput("My printer is not working.")}>Printer is not working</button>
              </div>
            </div>
          )}

          {messages.map((message) => (
            <div key={message.id} className={message.role === "user" ? "message-row user-row" : "message-row assistant-row"}>
              <div className={message.role === "user" ? "avatar user-avatar" : "avatar ai-avatar"}>
                {message.role === "user" ? "You" : "AI"}
              </div>
              <div className={message.role === "user" ? "message-bubble user-message" : "message-bubble assistant-message"}>
                {message.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="message-row assistant-row">
              <div className="avatar ai-avatar">AI</div>
              <div className="message-bubble assistant-message typing"><span /><span /><span /></div>
            </div>
          )}
        </div>

        <div className="input-area">
          <form className="message-form" onSubmit={sendMessage}>
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Describe an IT support problem..."
              rows={1}
              maxLength={500}
              disabled={loading}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button type="submit" disabled={loading || input.trim().length === 0}>
              {loading ? "Thinking..." : "Send"}
            </button>
          </form>
          <p className="input-note">{DEMO_MODE
            ? "Safe demo mode. Messages stay in this browser and use no paid API."
            : "AI can make mistakes. Verify important technical or safety information."}</p>
        </div>
      </section>

      <aside className="tickets-panel">
        <div className="tickets-header">
          <div><h2>Support Tickets</h2><p>{tickets.length} total</p></div>
          <button className="refresh-button" onClick={() => DEMO_MODE ? window.location.reload() : void loadTickets()} title="Refresh tickets">↻</button>
        </div>
        <div className="ticket-list">
          {tickets.length === 0 && (
            <div className="empty-tickets">
              <div className="empty-ticket-icon" aria-hidden="true">#</div>
              <p>{DEMO_MODE
                ? "Ask for a technician or report a safety issue to create a ticket."
                : "No support tickets yet."}</p>
            </div>
          )}
          {tickets.map((ticket) => (
            <article className="ticket-card" key={ticket.id}>
              <div className="ticket-card-header">
                <span className="ticket-number">#{ticket.id}</span>
                <span className={getStatusClass(ticket.status)}>{ticket.status}</span>
              </div>
              <h3>{ticket.title}</h3>
              <p className="ticket-description">{ticket.description}</p>
              <div className="ticket-actions">
                <label htmlFor={`ticket-status-${ticket.id}`}>Status</label>
                <select
                  id={`ticket-status-${ticket.id}`}
                  value={ticket.status}
                  onChange={(event) => updateTicketStatus(ticket.id, event.target.value as Ticket["status"])}
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </article>
          ))}
        </div>
      </aside>
    </main>
  );
}
