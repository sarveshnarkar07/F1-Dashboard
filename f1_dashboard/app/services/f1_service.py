import fastf1 as ff1
import fastf1.plotting
import pandas as pd
from typing import Optional, List, Dict, Any
import logging
from app.core.config import settings
from app.models.schemas import SessionType

logger = logging.getLogger(__name__)

class F1DataService:
    def __init__(self):
        self.setup_cache()
        fastf1.plotting.setup_mpl(mpl_timedelta_support=False, color_scheme='fastf1')
    
    def setup_cache(self):
        """Configure FastF1 cache"""
        if settings.CACHE_ENABLED:
            ff1.Cache.enable_cache(settings.CACHE_DIR)
    
    def get_available_years(self) -> List[int]:
        """Get list of available years"""
        return list(range(2018, pd.Timestamp.now().year + 1))
    
    def get_events_schedule(self, year: int) -> List[Dict[str, Any]]:
        """Get events schedule for a given year"""
        try:
            schedule = ff1.get_event_schedule(year)
            return schedule.to_dict('records')
        except Exception as e:
            logger.error(f"Error getting events schedule for {year}: {e}")
            return []
    
    def load_session_data(self, year: int, grand_prix: str, session_type: SessionType):
        """Load session data"""
        try:
            session = ff1.get_session(year, grand_prix, session_type.value)
            session.load()
            return session
        except Exception as e:
            logger.error(f"Error loading session data: {e}")
            raise ValueError(f"Could not load session data: {e}")
    
    def get_session_overview(self, session) -> Dict[str, Any]:
        """Get session overview data"""
        overview = {
            "year": session.event.year,
            "grand_prix": session.event.EventName,
            "session_type": session.name,
            "total_laps": 0,
            "results": []
        }
        
        if hasattr(session, 'laps') and not session.laps.empty:
            overview["total_laps"] = len(session.laps['LapNumber'].unique())
        
        if hasattr(session, 'results') and not session.results.empty:
            overview["results"] = session.results[['Position', 'Abbreviation', 'TeamName', 'Points']].to_dict('records')
        
        return overview
    
    def get_lap_times(self, session, drivers: List[str] = None) -> List[Dict[str, Any]]:
        """Get lap time data for specified drivers"""
        if not hasattr(session, 'laps') or session.laps.empty:
            return []
        
        laps_data = []
        drivers_to_analyze = drivers or session.drivers
        
        for driver in drivers_to_analyze:
            driver_laps = session.laps.pick_driver(driver)
            if not driver_laps.empty:
                for _, lap in driver_laps.iterrows():
                    laps_data.append({
                        "driver": session.get_driver(driver)['Abbreviation'],
                        "lap_number": lap['LapNumber'],
                        "lap_time": lap['LapTime'].total_seconds() if pd.notna(lap['LapTime']) else None,
                        "compound": lap.get('Compound', 'N/A')
                    })
        
        return laps_data
    
    def get_fastest_laps(self, session, drivers: List[str] = None) -> List[Dict[str, Any]]:
        """Get fastest lap data for drivers"""
        if not hasattr(session, 'laps') or session.laps.empty:
            return []
        
        fastest_laps = []
        drivers_to_analyze = drivers or session.drivers
        
        for driver in drivers_to_analyze:
            driver_fastest = session.laps.pick_driver(driver).pick_fastest()
            if not driver_fastest.empty:
                fastest_laps.append({
                    "driver": session.get_driver(driver)['Abbreviation'],
                    "lap_time": driver_fastest['LapTime'].total_seconds(),
                    "lap_number": driver_fastest['LapNumber'],
                    "compound": driver_fastest.get('Compound', 'N/A')
                })
        
        return sorted(fastest_laps, key=lambda x: x['lap_time'])
    
    def get_telemetry_data(self, session, driver1: str, driver2: str) -> Dict[str, Any]:
        """Get telemetry data for two drivers"""
        try:
            lap_driver1 = session.laps.pick_driver(driver1).pick_fastest()
            lap_driver2 = session.laps.pick_driver(driver2).pick_fastest()
            
            tel_driver1 = lap_driver1.get_telemetry()
            tel_driver2 = lap_driver2.get_telemetry()
            
            return {
                "driver1": {
                    "driver": session.get_driver(driver1)['Abbreviation'],
                    "distance": tel_driver1['Distance'].tolist(),
                    "speed": tel_driver1['Speed'].tolist(),
                    "throttle": tel_driver1['Throttle'].tolist(),
                    "brake": tel_driver1['Brake'].tolist()
                },
                "driver2": {
                    "driver": session.get_driver(driver2)['Abbreviation'],
                    "distance": tel_driver2['Distance'].tolist(),
                    "speed": tel_driver2['Speed'].tolist(),
                    "throttle": tel_driver2['Throttle'].tolist(),
                    "brake": tel_driver2['Brake'].tolist()
                }
            }
        except Exception as e:
            logger.error(f"Error getting telemetry data: {e}")
            raise ValueError(f"Could not load telemetry data: {e}")
    
    def get_position_changes(self, session) -> List[Dict[str, Any]]:
        """Get position change data for all drivers"""
        if not hasattr(session, 'laps') or session.laps.empty:
            return []
        
        position_data = []
        
        for driver in session.drivers:
            driver_laps = session.laps.pick_driver(driver)
            if len(driver_laps) > 0:
                driver_abbr = session.get_driver(driver)['Abbreviation']
                
                position_data.append({
                    "driver": driver_abbr,
                    "lap_numbers": driver_laps['LapNumber'].tolist(),
                    "positions": driver_laps['Position'].tolist(),
                    "color": fastf1.plotting.get_driver_color(driver_abbr, session)
                })
        
        return position_data
    
    def get_tire_strategy(self, session) -> List[Dict[str, Any]]:
        """Get tire strategy data"""
        if not hasattr(session, 'laps') or session.laps.empty:
            return []
        
        stints_data = []
        
        for driver in session.drivers:
            driver_laps = session.laps.pick_driver(driver)
            if not driver_laps.empty:
                stints = driver_laps[['LapNumber', 'Compound', 'Stint']]
                stints = stints.groupby('Stint').agg({
                    'LapNumber': ['min', 'max', 'count'],
                    'Compound': 'first'
                }).reset_index()
                
                stints.columns = ['Stint', 'StartLap', 'EndLap', 'LapCount', 'Compound']
                
                for _, stint in stints.iterrows():
                    stints_data.append({
                        "driver": session.get_driver(driver)['Abbreviation'],
                        "stint": int(stint['Stint']),
                        "start_lap": int(stint['StartLap']),
                        "end_lap": int(stint['EndLap']),
                        "lap_count": int(stint['LapCount']),
                        "compound": stint['Compound']
                    })
        
        return stints_data