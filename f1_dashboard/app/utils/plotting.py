import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from typing import List, Dict, Any

def create_lap_times_plot(lap_times: List[Dict[str, Any]]):
    """Create lap times visualization"""
    fig = go.Figure()
    
    # Group by driver
    drivers = set([lap['driver'] for lap in lap_times if lap['lap_time'] is not None])
    
    for driver in drivers:
        driver_laps = [lap for lap in lap_times if lap['driver'] == driver and lap['lap_time'] is not None]
        if driver_laps:
            fig.add_trace(go.Scatter(
                x=[lap['lap_number'] for lap in driver_laps],
                y=[lap['lap_time'] for lap in driver_laps],
                mode='lines+markers',
                name=driver,
                line=dict(width=2)
            ))
    
    fig.update_layout(
        title="Lap Times Comparison",
        xaxis_title="Lap Number",
        yaxis_title="Lap Time (seconds)",
        height=500,
        showlegend=True
    )
    
    return fig

def create_telemetry_plot(telemetry_data: Dict[str, Any]):
    """Create telemetry comparison visualization"""
    fig = make_subplots(
        rows=3, cols=1,
        subplot_titles=('Speed (km/h)', 'Throttle (%)', 'Brake'),
        vertical_spacing=0.1
    )
    
    driver1_data = telemetry_data['driver1']
    driver2_data = telemetry_data['driver2']
    
    # Speed
    fig.add_trace(
        go.Scatter(x=driver1_data['distance'], y=driver1_data['speed'],
                  name=f"{driver1_data['driver']} Speed",
                  line=dict(color='red')),
        row=1, col=1
    )
    fig.add_trace(
        go.Scatter(x=driver2_data['distance'], y=driver2_data['speed'],
                  name=f"{driver2_data['driver']} Speed",
                  line=dict(color='blue')),
        row=1, col=1
    )
    
    # Throttle
    fig.add_trace(
        go.Scatter(x=driver1_data['distance'], y=driver1_data['throttle'],
                  name=f"{driver1_data['driver']} Throttle",
                  line=dict(color='red'), showlegend=False),
        row=2, col=1
    )
    fig.add_trace(
        go.Scatter(x=driver2_data['distance'], y=driver2_data['throttle'],
                  name=f"{driver2_data['driver']} Throttle",
                  line=dict(color='blue'), showlegend=False),
        row=2, col=1
    )
    
    # Brake
    fig.add_trace(
        go.Scatter(x=driver1_data['distance'], y=driver1_data['brake'],
                  name=f"{driver1_data['driver']} Brake",
                  line=dict(color='red'), showlegend=False),
        row=3, col=1
    )
    fig.add_trace(
        go.Scatter(x=driver2_data['distance'], y=driver2_data['brake'],
                  name=f"{driver2_data['driver']} Brake",
                  line=dict(color='blue'), showlegend=False),
        row=3, col=1
    )
    
    fig.update_layout(height=800, title_text="Telemetry Comparison")
    fig.update_xaxes(title_text="Distance (m)", row=3, col=1)
    
    return fig

def create_position_changes_plot(position_data: List[Dict[str, Any]]):
    """Create position changes visualization"""
    fig = go.Figure()
    
    for driver_data in position_data:
        fig.add_trace(go.Scatter(
            x=driver_data['lap_numbers'],
            y=driver_data['positions'],
            mode='lines',
            name=driver_data['driver'],
            line=dict(color=driver_data['color'], width=2)
        ))
    
    fig.update_layout(
        title="Position Changes During Race",
        xaxis_title="Lap",
        yaxis_title="Position",
        height=500,
        showlegend=True,
        yaxis=dict(autorange="reversed", range=[20.5, 0.5])
    )
    
    return fig

def create_tire_strategy_plot(tire_data: List[Dict[str, Any]]):
    """Create tire strategy visualization"""
    fig = go.Figure()
    
    compounds = set([stint['compound'] for stint in tire_data])
    
    for compound in compounds:
        compound_data = [stint for stint in tire_data if stint['compound'] == compound]
        fig.add_trace(go.Scatter(
            x=[stint['start_lap'] for stint in compound_data],
            y=[stint['driver'] for stint in compound_data],
            mode='markers',
            marker=dict(size=15, symbol='square'),
            name=compound
        ))
    
    fig.update_layout(
        title="Tire Strategy",
        xaxis_title="Lap Number",
        yaxis_title="Driver",
        height=500,
        showlegend=True
    )
    
    return fig