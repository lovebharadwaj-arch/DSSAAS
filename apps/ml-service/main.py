import os
import re
from fastapi import FastAPI

import uvicorn


from fastapi.middleware.cors import CORSMiddleware


from api.routes.ml_routes import router as ml_router
from api.routes.unsupervised_routes import router as unsupervised_router
from api.routes.data_cleaning_routes import router as data_cleaning_router
from api.routes.chatbot_routes import router as chatbot_router
from api.routes.models_routes import router as models_router
from powerbi.routes import router as powerbi_router
from api.routes.csv_routes import router as csv_router
from api.routes.nlp_routes import router as nlp_router
from api.routes.deep_learning_routes import router as deep_learning_router
from api.routes.computer_vision_routes import router as computer_vision_router
from sql_services.api.routes.sql_routes import router as sql_router


# --------------------------------------------------
# FastAPI Application
# --------------------------------------------------

app = FastAPI(
    title="DSSAAS Machine Learning Service",
    description="Machine Learning API for DSSAAS",
    version="1.0.0",
)

# --------------------------------------------------
# Router Registration
# --------------------------------------------------
app.include_router(models_router)
app.include_router(nlp_router)
app.include_router(deep_learning_router)
app.include_router(computer_vision_router)
app.include_router(csv_router, prefix="/csv")
app.include_router(ml_router, prefix="/ml")
app.include_router(unsupervised_router, prefix="/unsupervised")
app.include_router(data_cleaning_router)
app.include_router(chatbot_router, prefix="/api")
app.include_router(powerbi_router)


# --------------------------------------------------
# CORS Configuration
# --------------------------------------------------

allowed_origins = (
    os.getenv(
        "ML_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in allowed_origins
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# General Routes
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "service": "ml-service",
        "status": "ok",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "ml-service",
    }


# --------------------------------------------------
# SQL ROutes
# --------------------------------------------------


app.include_router(sql_router)

# --------------------------------------------------
# Application Startup
# --------------------------------------------------

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
    )

