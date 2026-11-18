"""Request and response schemas for the DSSAAS chatbot."""

from typing import Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatContext(BaseModel):
    task: str | None = None
    dataset_id: str | None = None
    dataset_name: str | None = None
    organization_id: str | None = None


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=30)
    context: ChatContext | None = None


class ChatResponse(BaseModel):
    success: bool = True
    reply: str
    suggestions: list[str]
