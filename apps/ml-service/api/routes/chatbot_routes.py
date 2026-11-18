"""FastAPI routes for the DSSAAS AI assistant."""

from fastapi import APIRouter

from chatbot.schemas import ChatRequest, ChatResponse
from chatbot.service import ChatbotService

router = APIRouter(prefix="/chat", tags=["chatbot"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    reply, suggestions = ChatbotService.answer(
        request.message,
        context=request.context,
        history=request.history,
    )
    return ChatResponse(reply=reply, suggestions=suggestions)
