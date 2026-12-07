from typing import Literal

from pydantic import BaseModel, Field


class NLPTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100000)
    language: str = Field(default="auto", max_length=20)


class NLPBatchRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=1000)


class TextSimilarityRequest(BaseModel):
    text_a: str = Field(min_length=1, max_length=100000)
    text_b: str = Field(min_length=1, max_length=100000)


class SummarizeRequest(BaseModel):
    text: str = Field(min_length=20, max_length=100000)
    sentence_count: int = Field(default=3, ge=1, le=10)


class KeywordRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100000)
    limit: int = Field(default=10, ge=1, le=50)


class TextClassificationRequest(BaseModel):
    texts: list[str] = Field(min_length=2, max_length=10000)
    labels: list[str] = Field(min_length=2, max_length=10000)
    prediction_text: str = Field(default="", max_length=100000)
