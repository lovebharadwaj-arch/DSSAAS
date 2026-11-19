from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from powerbi.schemas import (
    AnalyzeRequest,
    CalculateRequest,
    ExportRequest,
    TransformRequest,
    VisualRequest,
)
from powerbi.service import PowerBIService


router = APIRouter(prefix="/powerbi", tags=["Power BI"])


@router.post("/inspect")
def inspect_dataset(payload: dict):
    try:
        rows = payload.get("rows")
        if not isinstance(rows, list):
            raise ValueError("rows must be a list")
        return {"success": True, **PowerBIService.inspect(rows)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/profile")
def profile_dataset(payload: dict):
    try:
        rows = payload.get("rows")
        if not isinstance(rows, list):
            raise ValueError("rows must be a list")
        return {"success": True, **PowerBIService.profile(rows)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/analyze")
def analyze_dataset(request: AnalyzeRequest):
    try:
        return {"success": True, **PowerBIService.analyze(request)}
    except (ValueError, OverflowError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/preview")
def preview_dataset(payload: dict):
    try:
        rows = payload.get("rows")
        if not isinstance(rows, list):
            raise ValueError("rows must be a list")
        limit = min(max(int(payload.get("limit", 100)), 1), 1000)
        return {"success": True, **PowerBIService.preview(rows, limit)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/export")
def export_dataset(request: ExportRequest):
    try:
        content, media_type, filename = PowerBIService.export(request)
        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/transform")
def transform_dataset(request: TransformRequest):
    try:
        return {"success": True, **PowerBIService.transform(request)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/calculate")
def calculate_column(request: CalculateRequest):
    try:
        return {"success": True, **PowerBIService.calculate(request)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/visual")
def build_visual(request: VisualRequest):
    try:
        return {"success": True, **PowerBIService.visual(request)}
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
