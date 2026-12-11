from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum

class SessionType(str, Enum):
    RACE = "Race"
    QUALIFYING = "Qualifying"
    PRACTICE_1 = "Practice 1"
    PRACTICE_2 = "Practice 2"
    PRACTICE_3 = "Practice 3"
    SPRINT = "Sprint"
    SPRINT_QUALIFYING = "Sprint Qualifying"

class SessionRequest(BaseModel):
    year: int = Field(..., ge=2018, le=datetime.now().year, description="Season year")
    grand_prix: str = Field(..., description="Grand Prix name")
    session_type: SessionType = Field(..., description="Session type")

class LapAnalysisRequest(SessionRequest):
    drivers: List[str] = Field(default_factory=list, description="Driver codes to analyze")
    include_fastest_laps: bool = True

class TelemetryRequest(SessionRequest):
    driver1: str = Field(..., description="First driver code")
    driver2: str = Field(..., description="Second driver code")

class VisualizationOptions(BaseModel):
    show_lap_times: bool = True
    show_telemetry: bool = True
    show_position_changes: bool = True
    show_tire_strategy: bool = True

class SessionResponse(BaseModel):
    year: int
    grand_prix: str
    session_type: str
    total_laps: Optional[int]
    results: List[Dict[str, Any]] = []

class LapTimeData(BaseModel):
    driver: str
    lap_number: int
    lap_time: float
    compound: Optional[str]

class TelemetryData(BaseModel):
    driver: str
    distance: List[float]
    speed: List[float]
    throttle: List[float]
    brake: List[float]

class PositionChangeData(BaseModel):
    driver: str
    lap_numbers: List[int]
    positions: List[int]
    color: str

class TireStintData(BaseModel):
    driver: str
    stint: int
    start_lap: int
    end_lap: int
    lap_count: int
    compound: str