from fastapi import APIRouter, HTTPException, Depends
from typing import List, Dict, Any
from app.services.f1_service import F1DataService
from app.models.schemas import SessionRequest, SessionResponse

router = APIRouter()

def get_f1_service():
    return F1DataService()

@router.get("/years", response_model=List[int])
async def get_available_years(
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get list of available years"""
    return f1_service.get_available_years()

@router.get("/events/{year}", response_model=List[Dict[str, Any]])
async def get_events_schedule(
    year: int,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Get events schedule for a given year"""
    events = f1_service.get_events_schedule(year)
    if not events:
        raise HTTPException(status_code=404, detail=f"No events found for year {year}")
    return events

@router.post("/load", response_model=SessionResponse)
async def load_session(
    session_request: SessionRequest,
    f1_service: F1DataService = Depends(get_f1_service)
):
    """Load session data"""
    try:
        session = f1_service.load_session_data(
            session_request.year,
            session_request.grand_prix,
            session_request.session_type
        )
        overview = f1_service.get_session_overview(session)
        return SessionResponse(**overview)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {e}")