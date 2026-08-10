from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import OpenAI, RateLimitError

from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Text,
    ForeignKey
)

from sqlalchemy.orm import (
    declarative_base,
    sessionmaker,
    Session,
    relationship
)

import json
import os


# ============================================================
# Environment
# ============================================================

load_dotenv()

if not os.getenv("OPENAI_API_KEY"):
    raise RuntimeError(
        "OPENAI_API_KEY was not found in .env"
    )

client = OpenAI()


# ============================================================
# Database
# ============================================================

DATABASE_URL = "sqlite:///./tickets.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={
        "check_same_thread": False
    }
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


# ============================================================
# Database Models
# ============================================================

class TicketDB(Base):
    __tablename__ = "tickets"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    title = Column(
        String,
        nullable=False
    )

    description = Column(
        Text,
        nullable=False
    )

    status = Column(
        String,
        default="Open"
    )


class ConversationDB(Base):
    __tablename__ = "conversations"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    title = Column(
        String,
        default="New Conversation"
    )

    messages = relationship(
        "MessageDB",
        back_populates="conversation",
        cascade="all, delete-orphan"
    )


class MessageDB(Base):
    __tablename__ = "messages"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    conversation_id = Column(
        Integer,
        ForeignKey("conversations.id"),
        nullable=False
    )

    role = Column(
        String,
        nullable=False
    )

    content = Column(
        Text,
        nullable=False
    )

    conversation = relationship(
        "ConversationDB",
        back_populates="messages"
    )


# Create tables if they do not exist
Base.metadata.create_all(bind=engine)


# ============================================================
# Database Dependency
# ============================================================

def get_db():
    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# ============================================================
# FastAPI App
# ============================================================

app = FastAPI(
    title="AI Support Assistant",
    description="AI-powered IT technical support API",
    version="3.0.0"
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,

    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000"
    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"]
)


# ============================================================
# Pydantic Models
# ============================================================

class Ticket(BaseModel):
    title: str
    description: str


class TicketUpdate(BaseModel):
    status: str


class ChatMessage(BaseModel):
    message: str
    conversation_id: int | None = None


# ============================================================
# Ticket Helper
# ============================================================

def create_support_ticket(
    db: Session,
    title: str,
    description: str
):

    new_ticket = TicketDB(
        title=title,
        description=description,
        status="Open"
    )

    db.add(new_ticket)

    db.commit()

    db.refresh(new_ticket)

    return {
        "id": new_ticket.id,
        "title": new_ticket.title,
        "description": new_ticket.description,
        "status": new_ticket.status
    }


# ============================================================
# Conversation Helpers
# ============================================================

def create_conversation(
    db: Session,
    title: str
):

    conversation = ConversationDB(
        title=title
    )

    db.add(conversation)

    db.commit()

    db.refresh(conversation)

    return conversation


def save_message(
    db: Session,
    conversation_id: int,
    role: str,
    content: str
):

    message = MessageDB(
        conversation_id=conversation_id,
        role=role,
        content=content
    )

    db.add(message)

    db.commit()

    db.refresh(message)

    return message


# ============================================================
# Home
# ============================================================

@app.get("/")
def home():

    return {
        "message":
            "AI Support Assistant API is running"
    }


# ============================================================
# Create Ticket
# ============================================================

@app.post("/tickets")
def create_ticket(
    ticket: Ticket,
    db: Session = Depends(get_db)
):

    return create_support_ticket(
        db=db,
        title=ticket.title,
        description=ticket.description
    )


# ============================================================
# Get All Tickets
# ============================================================

@app.get("/tickets")
def get_tickets(
    db: Session = Depends(get_db)
):

    tickets = (
        db.query(TicketDB)
        .order_by(TicketDB.id.desc())
        .all()
    )

    return [
        {
            "id": ticket.id,
            "title": ticket.title,
            "description": ticket.description,
            "status": ticket.status
        }
        for ticket in tickets
    ]


# ============================================================
# Get Ticket By ID
# ============================================================

@app.get("/tickets/{ticket_id}")
def get_ticket(
    ticket_id: int,
    db: Session = Depends(get_db)
):

    ticket = (
        db.query(TicketDB)
        .filter(
            TicketDB.id == ticket_id
        )
        .first()
    )

    if ticket is None:

        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )

    return {
        "id": ticket.id,
        "title": ticket.title,
        "description": ticket.description,
        "status": ticket.status
    }


# ============================================================
# Update Ticket Status
# ============================================================

@app.patch("/tickets/{ticket_id}")
def update_ticket(
    ticket_id: int,
    ticket_update: TicketUpdate,
    db: Session = Depends(get_db)
):

    ticket = (
        db.query(TicketDB)
        .filter(
            TicketDB.id == ticket_id
        )
        .first()
    )

    if ticket is None:

        raise HTTPException(
            status_code=404,
            detail="Ticket not found"
        )


    allowed_statuses = [
        "Open",
        "In Progress",
        "Resolved"
    ]


    if (
        ticket_update.status
        not in allowed_statuses
    ):

        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid status. "
                "Allowed statuses: "
                "Open, In Progress, Resolved"
            )
        )


    ticket.status = (
        ticket_update.status
    )

    db.commit()

    db.refresh(ticket)


    return {
        "id": ticket.id,
        "title": ticket.title,
        "description": ticket.description,
        "status": ticket.status
    }


# ============================================================
# Get Conversations
# ============================================================

@app.get("/conversations")
def get_conversations(
    db: Session = Depends(get_db)
):

    conversations = (
        db.query(ConversationDB)
        .order_by(
            ConversationDB.id.desc()
        )
        .all()
    )


    return [
        {
            "id":
                conversation.id,

            "title":
                conversation.title
        }

        for conversation
        in conversations
    ]


# ============================================================
# Get Conversation By ID
# ============================================================

@app.get(
    "/conversations/{conversation_id}"
)
def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db)
):

    conversation = (
        db.query(ConversationDB)
        .filter(
            ConversationDB.id
            == conversation_id
        )
        .first()
    )


    if conversation is None:

        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )


    messages = (
        db.query(MessageDB)

        .filter(
            MessageDB.conversation_id
            == conversation_id
        )

        .order_by(
            MessageDB.id
        )

        .all()
    )


    return {

        "id":
            conversation.id,

        "title":
            conversation.title,

        "messages": [

            {
                "id":
                    message.id,

                "role":
                    message.role,

                "content":
                    message.content
            }

            for message
            in messages
        ]
    }


# ============================================================
# AI Tools
# ============================================================

tools = [

    {
        "type":
            "function",

        "name":
            "create_support_ticket",

        "description":
            (
                "Create a support ticket when "
                "the user's IT problem cannot "
                "be safely resolved through "
                "basic troubleshooting, "
                "requires hardware repair, "
                "administrator assistance, "
                "or escalation to a human "
                "technician."
            ),

        "parameters": {

            "type":
                "object",

            "properties": {

                "title": {

                    "type":
                        "string",

                    "description":
                        (
                            "A short title "
                            "describing the "
                            "IT problem."
                        )
                },

                "description": {

                    "type":
                        "string",

                    "description":
                        (
                            "A clear summary "
                            "of the user's "
                            "problem and "
                            "important "
                            "troubleshooting "
                            "information."
                        )
                }
            },

            "required": [
                "title",
                "description"
            ],

            "additionalProperties":
                False
        },

        "strict":
            True
    }
]


# ============================================================
# AI Chat
# ============================================================

@app.post("/chat")
def chat(
    chat_message: ChatMessage,
    db: Session = Depends(get_db)
):

    try:

        # ----------------------------------------------------
        # Find or Create Conversation
        # ----------------------------------------------------

        if (
            chat_message.conversation_id
            is None
        ):

            title = (
                chat_message.message[:50]
            )

            conversation = (
                create_conversation(
                    db=db,
                    title=title
                )
            )


        else:

            conversation = (

                db.query(
                    ConversationDB
                )

                .filter(
                    ConversationDB.id
                    == chat_message
                    .conversation_id
                )

                .first()
            )


            if conversation is None:

                raise HTTPException(
                    status_code=404,
                    detail=(
                        "Conversation "
                        "not found"
                    )
                )


        # ----------------------------------------------------
        # Save User Message
        # ----------------------------------------------------

        save_message(
            db=db,

            conversation_id=
                conversation.id,

            role="user",

            content=
                chat_message.message
        )


        # ----------------------------------------------------
        # Load Conversation History
        # ----------------------------------------------------

        previous_messages = (

            db.query(MessageDB)

            .filter(
                MessageDB.conversation_id
                == conversation.id
            )

            .order_by(
                MessageDB.id
            )

            .all()
        )


        history = []


        for message in previous_messages:

            history.append(
                {
                    "role":
                        message.role,

                    "content":
                        message.content
                }
            )


        # ----------------------------------------------------
        # First AI Request
        # ----------------------------------------------------

        response = (
            client.responses.create(

                model="gpt-5.6",

                instructions=(
                    "You are an IT technical "
                    "support assistant. "

                    "Help users troubleshoot "
                    "computer, software, "
                    "network, and other "
                    "common IT problems. "

                    "Use the conversation "
                    "history to understand "
                    "follow-up questions. "

                    "Give clear and practical "
                    "troubleshooting steps. "

                    "If the problem involves "
                    "a serious hardware issue, "
                    "burning smell, "
                    "electrical danger, "
                    "likely hardware failure, "
                    "administrator-only access, "
                    "or cannot be safely "
                    "resolved through basic "
                    "troubleshooting, create "
                    "a support ticket using "
                    "the create_support_ticket "
                    "tool. "

                    "Do not create a ticket "
                    "for simple problems "
                    "that can reasonably "
                    "be solved by the user."
                ),

                input=history,

                tools=tools
            )
        )


        # ----------------------------------------------------
        # Tool Calling
        # ----------------------------------------------------

        tool_outputs = []


        for item in response.output:

            if (
                item.type
                == "function_call"
            ):

                if (
                    item.name
                    == "create_support_ticket"
                ):

                    arguments = (
                        json.loads(
                            item.arguments
                        )
                    )


                    new_ticket = (
                        create_support_ticket(

                            db=db,

                            title=
                                arguments[
                                    "title"
                                ],

                            description=
                                arguments[
                                    "description"
                                ]
                        )
                    )


                    tool_outputs.append(
                        {

                            "type":
                                "function_call_output",

                            "call_id":
                                item.call_id,

                            "output":
                                json.dumps(
                                    new_ticket
                                )
                        }
                    )


        # ----------------------------------------------------
        # Tool Was Used
        # ----------------------------------------------------

        if tool_outputs:

            final_response = (
                client.responses.create(

                    model="gpt-5.6",

                    instructions=(
                        "You are an IT "
                        "technical support "
                        "assistant. "

                        "Explain clearly "
                        "what happened. "

                        "If a support ticket "
                        "was created, tell "
                        "the user that the "
                        "issue has been "
                        "escalated and "
                        "include the ticket ID."
                    ),

                    previous_response_id=
                        response.id,

                    input=
                        tool_outputs
                )
            )


            ai_text = (
                final_response.output_text
            )


        # ----------------------------------------------------
        # Tool Was Not Used
        # ----------------------------------------------------

        else:

            ai_text = (
                response.output_text
            )


        # ----------------------------------------------------
        # Save AI Message
        # ----------------------------------------------------

        save_message(

            db=db,

            conversation_id=
                conversation.id,

            role="assistant",

            content=ai_text
        )


        # ----------------------------------------------------
        # Return Result
        # ----------------------------------------------------

        return {

            "conversation_id":
                conversation.id,

            "user_message":
                chat_message.message,

            "ai_response":
                ai_text
        }


    # ========================================================
    # OpenAI Rate Limit / Credits Error
    # ========================================================

    except RateLimitError:

        raise HTTPException(
            status_code=503,
            detail=(
                "AI service is currently "
                "unavailable. "
                "Please check the "
                "OpenAI API credits "
                "or usage limit."
            )
        )


    # ========================================================
    # Preserve FastAPI Errors
    # ========================================================

    except HTTPException:

        raise


    # ========================================================
    # Other Errors
    # ========================================================

    except Exception as error:

        print(
            "OpenAI Error:",
            error
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "An error occurred "
                "while communicating "
                "with the AI service."
            )
        )