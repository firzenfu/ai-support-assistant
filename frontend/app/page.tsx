"use client";

import { FormEvent, useEffect, useState } from "react";

const API_URL = "http://127.0.0.1:8000";

type Message = {
  id?: number;
  role: "user" | "assistant";
  content: string;
};

type Conversation = {
  id: number;
  title: string;
};

type Ticket = {
  id: number;
  title: string;
  description: string;
  status: "Open" | "In Progress" | "Resolved";
};

type ChatResponse = {
  conversation_id: number;
  user_message: string;
  ai_response: string;
};

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);

  const [input, setInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [ticketLoadingId, setTicketLoadingId] =
    useState<number | null>(null);

  useEffect(() => {
    loadConversations();
    loadTickets();
  }, []);

  // ============================================================
  // Conversations
  // ============================================================

  async function loadConversations() {
    try {
      const response = await fetch(
        `${API_URL}/conversations`
      );

      if (!response.ok) {
        throw new Error(
          "Failed to load conversations"
        );
      }

      const data: Conversation[] =
        await response.json();

      setConversations(data);
    } catch (error) {
      console.error(error);
    }
  }

  async function openConversation(id: number) {
    try {
      const response = await fetch(
        `${API_URL}/conversations/${id}`
      );

      if (!response.ok) {
        throw new Error(
          "Failed to load conversation"
        );
      }

      const data = await response.json();

      setConversationId(data.id);
      setMessages(data.messages);
    } catch (error) {
      console.error(error);
    }
  }

  function newChat() {
    setConversationId(null);
    setMessages([]);
    setInput("");
  }

  // ============================================================
  // Tickets
  // ============================================================

  async function loadTickets() {
    try {
      const response = await fetch(
        `${API_URL}/tickets`
      );

      if (!response.ok) {
        throw new Error(
          "Failed to load tickets"
        );
      }

      const data: Ticket[] =
        await response.json();

      setTickets(data);
    } catch (error) {
      console.error(error);
    }
  }

  async function updateTicketStatus(
    ticketId: number,
    status: Ticket["status"]
  ) {
    try {
      setTicketLoadingId(ticketId);

      const response = await fetch(
        `${API_URL}/tickets/${ticketId}`,
        {
          method: "PATCH",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            status,
          }),
        }
      );

      if (!response.ok) {
        const errorData =
          await response
            .json()
            .catch(() => null);

        throw new Error(
          errorData?.detail ||
            "Failed to update ticket"
        );
      }

      const updatedTicket: Ticket =
        await response.json();

      setTickets((previous) =>
        previous.map((ticket) =>
          ticket.id === ticketId
            ? updatedTicket
            : ticket
        )
      );
    } catch (error) {
      console.error(error);
    } finally {
      setTicketLoadingId(null);
    }
  }

  // ============================================================
  // Chat
  // ============================================================

  async function sendMessage(
    event: FormEvent
  ) {
    event.preventDefault();

    const text = input.trim();

    if (!text || loading) {
      return;
    }

    const userMessage: Message = {
      role: "user",
      content: text,
    };

    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    setInput("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/chat`,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            message: text,
            conversation_id:
              conversationId,
          }),
        }
      );

      if (!response.ok) {
        const errorData =
          await response
            .json()
            .catch(() => null);

        throw new Error(
          errorData?.detail ||
            "Failed to communicate with AI"
        );
      }

      const data: ChatResponse =
        await response.json();

      const assistantMessage: Message = {
        role: "assistant",
        content: data.ai_response,
      };

      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);

      if (conversationId === null) {
        setConversationId(
          data.conversation_id
        );

        await loadConversations();
      }

      // Refresh because AI may have created a ticket
      await loadTickets();
    } catch (error) {
      console.error(error);

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content:
            "Sorry, I could not connect to the AI support service.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // ============================================================
  // Status Helpers
  // ============================================================

  function getStatusClass(
    status: Ticket["status"]
  ) {
    if (status === "Resolved") {
      return "ticket-status resolved";
    }

    if (status === "In Progress") {
      return "ticket-status progress";
    }

    return "ticket-status open";
  }

  // ============================================================
  // UI
  // ============================================================

  return (
    <main className="app-shell">

      {/* =======================================================
          LEFT SIDEBAR
      ======================================================= */}

      <aside className="sidebar">

        <div className="brand">

          <div className="brand-icon">
            AI
          </div>

          <div>
            <h1>AI Support</h1>
            <p>IT Help Desk</p>
          </div>

        </div>


        <button
          className="new-chat-button"
          onClick={newChat}
        >
          + New Chat
        </button>


        <div className="section-heading">
          Conversations
        </div>


        <div className="conversation-list">

          {conversations.length === 0 && (
            <p className="empty-text">
              No conversations yet.
            </p>
          )}


          {conversations.map(
            (conversation) => (

              <button
                key={conversation.id}

                className={
                  conversationId ===
                  conversation.id
                    ? "conversation active"
                    : "conversation"
                }

                onClick={() =>
                  openConversation(
                    conversation.id
                  )
                }
              >

                <span className="conversation-icon">
                  💬
                </span>

                <span className="conversation-title">
                  {conversation.title}
                </span>

              </button>

            )
          )}

        </div>

      </aside>


      {/* =======================================================
          CENTER CHAT
      ======================================================= */}

      <section className="chat-section">

        <header className="chat-header">

          <div>
            <h2>
              AI Support Assistant
            </h2>

            <p>
              Intelligent technical support
            </p>
          </div>


          <div className="status">

            <span className="status-dot">
            </span>

            Online

          </div>

        </header>


        <div className="messages">

          {messages.length === 0 && (

            <div className="welcome">

              <div className="welcome-icon">
                AI
              </div>

              <h2>
                How can I help you today?
              </h2>

              <p>
                Describe your computer,
                network, software, or other
                IT problem.
              </p>


              <div className="examples">

                <button
                  onClick={() =>
                    setInput(
                      "My WiFi is not working."
                    )
                  }
                >
                  📶 My WiFi is not working
                </button>


                <button
                  onClick={() =>
                    setInput(
                      "My computer turns on but the screen is black."
                    )
                  }
                >
                  🖥️ My screen is black
                </button>


                <button
                  onClick={() =>
                    setInput(
                      "My printer is not working."
                    )
                  }
                >
                  🖨️ My printer is not working
                </button>

              </div>

            </div>

          )}


          {messages.map(
            (message, index) => (

              <div
                key={`${message.id ?? "new"}-${index}`}

                className={
                  message.role === "user"
                    ? "message-row user-row"
                    : "message-row assistant-row"
                }
              >

                <div
                  className={
                    message.role === "user"
                      ? "avatar user-avatar"
                      : "avatar ai-avatar"
                  }
                >
                  {message.role === "user"
                    ? "You"
                    : "AI"}
                </div>


                <div
                  className={
                    message.role === "user"
                      ? "message-bubble user-message"
                      : "message-bubble assistant-message"
                  }
                >
                  {message.content}
                </div>

              </div>

            )
          )}


          {loading && (

            <div className="message-row assistant-row">

              <div className="avatar ai-avatar">
                AI
              </div>

              <div className="message-bubble assistant-message typing">

                <span></span>
                <span></span>
                <span></span>

              </div>

            </div>

          )}

        </div>


        <div className="input-area">

          <form
            className="message-form"
            onSubmit={sendMessage}
          >

            <textarea
              value={input}

              onChange={(event) =>
                setInput(
                  event.target.value
                )
              }

              placeholder="Ask an IT support question..."

              rows={1}

              disabled={loading}

              onKeyDown={(event) => {

                if (
                  event.key === "Enter" &&
                  !event.shiftKey
                ) {

                  event.preventDefault();

                  event.currentTarget
                    .form
                    ?.requestSubmit();

                }

              }}
            />


            <button
              type="submit"

              disabled={
                loading ||
                input.trim().length === 0
              }
            >
              {loading
                ? "Thinking..."
                : "Send"}
            </button>

          </form>


          <p className="input-note">
            AI can make mistakes.
            Verify important technical
            or safety information.
          </p>

        </div>

      </section>


      {/* =======================================================
          RIGHT TICKETS PANEL
      ======================================================= */}

      <aside className="tickets-panel">

        <div className="tickets-header">

          <div>
            <h2>
              Support Tickets
            </h2>

            <p>
              {tickets.length} total
            </p>
          </div>


          <button
            className="refresh-button"
            onClick={loadTickets}
            title="Refresh tickets"
          >
            ↻
          </button>

        </div>


        <div className="ticket-list">

          {tickets.length === 0 && (

            <div className="empty-tickets">

              <div className="empty-ticket-icon">
                🎫
              </div>

              <p>
                No support tickets yet.
              </p>

            </div>

          )}


          {tickets.map((ticket) => (

            <article
              className="ticket-card"
              key={ticket.id}
            >

              <div className="ticket-card-header">

                <span className="ticket-number">
                  #{ticket.id}
                </span>


                <span
                  className={
                    getStatusClass(
                      ticket.status
                    )
                  }
                >
                  {ticket.status}
                </span>

              </div>


              <h3>
                {ticket.title}
              </h3>


              <p className="ticket-description">
                {ticket.description}
              </p>


              <div className="ticket-actions">

                <label
                  htmlFor={
                    `ticket-status-${ticket.id}`
                  }
                >
                  Status
                </label>


                <select
                  id={
                    `ticket-status-${ticket.id}`
                  }

                  value={ticket.status}

                  disabled={
                    ticketLoadingId ===
                    ticket.id
                  }

                  onChange={(event) =>
                    updateTicketStatus(
                      ticket.id,
                      event.target.value as Ticket["status"]
                    )
                  }
                >

                  <option value="Open">
                    Open
                  </option>

                  <option value="In Progress">
                    In Progress
                  </option>

                  <option value="Resolved">
                    Resolved
                  </option>

                </select>

              </div>

            </article>

          ))}

        </div>

      </aside>

    </main>
  );
}