from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from app.services.model_service import ModelPlanResponse, ModelPlannerService, ModelStatusResponse, ModelTestRequest


router = APIRouter(prefix="/api/model", tags=["model"])


def get_model_service(request: Request) -> ModelPlannerService:
    return request.app.state.model_service


@router.get("/status", response_model=ModelStatusResponse)
def model_status(service: ModelPlannerService = Depends(get_model_service)) -> ModelStatusResponse:
    return service.status()


@router.post("/test", response_model=ModelPlanResponse)
def model_test(
    request: ModelTestRequest,
    service: ModelPlannerService = Depends(get_model_service),
) -> ModelPlanResponse:
    return service.plan(request.instruction)
