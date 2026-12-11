from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import Response
import json
from app.services.f1_service import F1DataService
from app.models.schemas import SessionRequest
from app.utils.plotting import (
    create_lap_times_plot,
    create_telemetry_plot,
    create_position_changes_plot,
    create_tire_strategy_plot
)

router = APIRouter()

def get_f1_service():
    return F1DataService()

@router.post("/lap-times/plot")
async def get_lap_times_plot(
    request: SessionRequest,
    drivers: str = "",  # Comma-separated driver codes
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Generate lap times visualization"""
    try:
        driver_list = [d.strip() for d in drivers.split(",")] if drivers else []
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        lap_times = f1_service.get_lap_times(session, driver_list or None)
        
        if not lap_times:
            raise HTTPException(status_code=404, detail="No lap time data available")
        
        fig = create_lap_times_plot(lap_times)
        return Response(fig.to_json(), media_type="application/json")
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/telemetry/plot")
async def get_telemetry_plot(
    request: SessionRequest,
    driver1: str,
    driver2: str,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Generate telemetry comparison visualization"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        telemetry_data = f1_service.get_telemetry_data(session, driver1, driver2)
        
        fig = create_telemetry_plot(telemetry_data)
        return Response(fig.to_json(), media_type="application/json")
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/position-changes/plot")
async def get_position_changes_plot(
    request: SessionRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Generate position changes visualization"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        position_data = f1_service.get_position_changes(session)
        
        if not position_data:
            raise HTTPException(status_code=404, detail="No position data available")
        
        fig = create_position_changes_plot(position_data)
        return Response(fig.to_json(), media_type="application/json")
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/tire-strategy/plot")
async def get_tire_strategy_plot(
    request: SessionRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Generate tire strategy visualization"""
    try:
        session = f1_service.load_session_data(
            request.year, request.grand_prix, request.session_type
        )
        tire_data = f1_service.get_tire_strategy(session)
        
        if not tire_data:
            raise HTTPException(status_code=404, detail="No tire strategy data available")
        
        fig = create_tire_strategy_plot(tire_data)
        return Response(fig.to_json(), media_type="application/json")
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))