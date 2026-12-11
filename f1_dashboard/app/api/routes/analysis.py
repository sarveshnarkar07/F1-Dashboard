from fastapi import APIRouter, HTTPException, Depends
from typing import List, Dict, Any
from app.services.f1_service import F1DataService
from app.models.schemas import (
    SessionRequest, LapAnalysisRequest, TelemetryRequest,
    LapTimeData, TelemetryData, PositionChangeData, TireStintData
)

router = APIRouter()

def get_f1_service():
    return F1DataService()

@router.post("/lap-times", response_model=List[LapTimeData])
async def get_lap_times(
    request: LapAnalysisRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get lap time analysis data"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        lap_times = f1_service.get_lap_times(session, request.drivers)
        return lap_times
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/fastest-laps", response_model=List[Dict[str, Any]])
async def get_fastest_laps(
    request: LapAnalysisRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get fastest laps data"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        fastest_laps = f1_service.get_fastest_laps(session, request.drivers)
        return fastest_laps
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/telemetry", response_model=Dict[str, TelemetryData])
async def get_telemetry_comparison(
    request: TelemetryRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get telemetry comparison data"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        telemetry_data = f1_service.get_telemetry_data(
            session, request.driver1, request.driver2
        )
        return telemetry_data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/position-changes", response_model=List[PositionChangeData])
async def get_position_changes(
    request: SessionRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get position changes data"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        position_data = f1_service.get_position_changes(session)
        return position_data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/tire-strategy", response_model=List[TireStintData])
async def get_tire_strategy(
    request: SessionRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get tire strategy data"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        tire_data = f1_service.get_tire_strategy(session)
        return tire_data
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))