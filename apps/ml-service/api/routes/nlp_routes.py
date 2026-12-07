from fastapi import APIRouter, HTTPException

from schemas.nlp_schema import (
    NLPTextRequest,
    NLPBatchRequest,
    TextSimilarityRequest,
    SummarizeRequest,
    KeywordRequest,
    TextClassificationRequest,
)
from services.nlp_service import NLPService

router = APIRouter(prefix="/nlp", tags=["Natural Language Processing"])


@router.post("/preprocess")
def preprocess(request: NLPTextRequest):
    return {"success": True, "result": NLPService.preprocess(request.text)}


@router.post("/sentiment")
def sentiment(request: NLPTextRequest):
    return {"success": True, "result": NLPService.sentiment(request.text)}


@router.post("/language")
def language(request: NLPTextRequest):
    return {"success": True, "result": NLPService.language(request.text)}


@router.post("/entities")
def entities(request: NLPTextRequest):
    return {"success": True, "result": NLPService.entities(request.text)}


@router.post("/keywords")
def keywords(request: KeywordRequest):
    return {"success": True, "result": NLPService.keywords(request.text, request.limit)}


@router.post("/summarize")
def summarize(request: SummarizeRequest):
    return {"success": True, "result": NLPService.summarize(request.text, request.sentence_count)}


@router.post("/similarity")
def similarity(request: TextSimilarityRequest):
    return {"success": True, "result": NLPService.similarity(request.text_a, request.text_b)}


@router.post("/classify")
def classify(request: TextClassificationRequest):
    try:
        return NLPService.classify(request.texts, request.labels, request.prediction_text)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.post("/batch-sentiment")
def batch_sentiment(request: NLPBatchRequest):
    results = [{"text": text, **NLPService.sentiment(text)} for text in request.texts]
    return {"success": True, "results": results}
