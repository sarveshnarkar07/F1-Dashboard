import random
import time
import threading
from datetime import datetime
from enum import Enum
from typing import Dict, List, Optional, Callable
import math

class EventType(Enum):
    FORMULA_E = "Formula E"
    MOTOGP = "MotoGP"
    DRONE_RACE = "Drone Racing"
    SUPPLY_CHAIN = "Supply Chain"
    TRAFFIC = "Traffic Flow"

class AgentStatus(Enum):
    RACING = "Racing"
    PIT_STOP = "Pit Stop"
    ACCIDENT = "Accident"
    FINISHED = "Finished"
    DNF = "Did Not Finish"

class Agent:
    def __init__(self, id: int, name: str, base_speed: float, reliability: float = 0.95):
        self.id = id
        self.name = name
        self.base_speed = base_speed
        self.reliability = reliability
        self.position = 0.0  # distance covered
        self.lap = 1
        self.status = AgentStatus.RACING
        self.pit_stop_count = 0
        self.last_pit_lap = 0
        self.current_speed = base_speed
        self.performance_modifier = 1.0
        self.finished_time = None
        
    def update(self, track_length: float, time_delta: float, event_handler: Callable):
        if self.status != AgentStatus.RACING:
            return
            
        # Random events based on reliability
        if random.random() > self.reliability:
            if random.random() < 0.3:  # 30% chance of accident
                self.status = AgentStatus.ACCIDENT
                event_handler(self, "accident")
                return
            else:  # Performance drop
                self.performance_modifier *= 0.8
                event_handler(self, "performance_drop")
        
        # Pit stop logic (every 5-8 laps)
        if (self.lap - self.last_pit_lap) >= random.randint(5, 8):
            self.status = AgentStatus.PIT_STOP
            self.pit_stop_count += 1
            self.last_pit_lap = self.lap
            event_handler(self, "pit_stop")
            return
        
        # Calculate distance covered
        distance_covered = self.current_speed * self.performance_modifier * time_delta
        self.position += distance_covered
        
        # Check lap completion
        if self.position >= track_length * self.lap:
            self.lap += 1
            event_handler(self, "lap_completed")

class Event:
    def __init__(self, agent: Agent, event_type: str, timestamp: datetime):
        self.agent = agent
        self.type = event_type
        self.timestamp = timestamp
        self.message = self._generate_message()
    
    def _generate_message(self):
        if self.type == "lap_completed":
            return f"{self.agent.name} completed lap {self.agent.lap - 1}"
        elif self.type == "pit_stop":
            return f"{self.agent.name} enters pit stop"
        elif self.type == "accident":
            return f"{self.agent.name} has an accident!"
        elif self.type == "performance_drop":
            return f"{self.agent.name} experiences performance issues"
        return f"{self.agent.name} - {self.type}"

class MobilityEventSimulator:
    def __init__(self, event_type: EventType, track_length: float, total_laps: int):
        self.event_type = event_type
        self.track_length = track_length
        self.total_laps = total_laps
        self.agents: List[Agent] = []
        self.events: List[Event] = []
        self.is_running = False
        self.start_time = None
        self.current_time = 0.0
        self.lock = threading.Lock()
        
    def add_agent(self, name: str, base_speed: float, reliability: float = 0.95):
        agent_id = len(self.agents) + 1
        agent = Agent(agent_id, name, base_speed, reliability)
        self.agents.append(agent)
        return agent
    
    def event_handler(self, agent: Agent, event_type: str):
        with self.lock:
            event = Event(agent, event_type, datetime.now())
            self.events.append(event)
            print(f"[{event.timestamp.strftime('%H:%M:%S')}] {event.message}")
            
            if event_type == "pit_stop":
                # Simulate pit stop duration
                threading.Timer(2.0, self._complete_pit_stop, [agent]).start()
    
    def _complete_pit_stop(self, agent: Agent):
        with self.lock:
            if agent.status == AgentStatus.PIT_STOP:
                agent.status = AgentStatus.RACING
                agent.performance_modifier = 1.0  # Reset performance after pit stop
                event = Event(agent, "pit_exit", datetime.now())
                self.events.append(event)
                print(f"[{event.timestamp.strftime('%H:%M:%S')}] {agent.name} exits pit stop")
    
    def get_leaderboard(self) -> List[Dict]:
        """Generate current leaderboard sorted by position (descending)"""
        racing_agents = [agent for agent in self.agents if agent.status != AgentStatus.FINISHED]
        finished_agents = [agent for agent in self.agents if agent.status == AgentStatus.FINISHED]
        
        # Sort racing agents by lap (desc) then position (desc)
        racing_agents.sort(key=lambda x: (-x.lap, -x.position))
        
        # Sort finished agents by finished time
        finished_agents.sort(key=lambda x: x.finished_time if x.finished_time else float('inf'))
        
        leaderboard = []
        
        # Add finished agents first
        for i, agent in enumerate(finished_agents):
            leaderboard.append({
                'position': i + 1,
                'name': agent.name,
                'lap': f"{self.total_laps}/{self.total_laps}",
                'status': 'Finished',
                'pit_stops': agent.pit_stop_count,
                'finished_time': f"{agent.finished_time:.2f}s" if agent.finished_time else "N/A"
            })
        
        # Add racing agents
        for i, agent in enumerate(racing_agents, start=len(finished_agents) + 1):
            progress = min(100, (agent.position / (self.track_length * self.total_laps)) * 100)
            leaderboard.append({
                'position': i,
                'name': agent.name,
                'lap': f"{agent.lap}/{self.total_laps}",
                'status': agent.status.value,
                'pit_stops': agent.pit_stop_count,
                'progress': f"{progress:.1f}%"
            })
        
        return leaderboard
    
    def display_leaderboard(self):
        """Display formatted leaderboard"""
        leaderboard = self.get_leaderboard()
        
        print("\n" + "="*80)
        print(f"{self.event_type.value} - LIVE LEADERBOARD")
        print("="*80)
        print(f"{'Pos':<4} {'Name':<20} {'Lap':<8} {'Status':<15} {'Pit Stops':<10} {'Info':<15}")
        print("-"*80)
        
        for entry in leaderboard:
            if 'progress' in entry:
                info = entry['progress']
            else:
                info = entry['finished_time']
            
            print(f"{entry['position']:<4} {entry['name']:<20} {entry['lap']:<8} "
                  f"{entry['status']:<15} {entry['pit_stops']:<10} {info:<15}")
        
        print("="*80)
    
    def update_simulation(self, time_delta: float):
        """Update simulation state"""
        with self.lock:
            self.current_time += time_delta
            
            for agent in self.agents:
                if agent.status == AgentStatus.RACING:
                    agent.update(self.track_length, time_delta, self.event_handler)
                    
                    # Check if agent finished
                    if agent.lap > self.total_laps:
                        agent.status = AgentStatus.FINISHED
                        agent.finished_time = self.current_time
                        self.event_handler(agent, "finished")
    
    def run_simulation(self, time_scale: float = 1.0):
        """Run the simulation"""
        self.is_running = True
        self.start_time = time.time()
        
        print(f"Starting {self.event_type.value} simulation!")
        print(f"Track length: {self.track_length} units, Total laps: {self.total_laps}")
        print(f"Number of agents: {len(self.agents)}")
        
        try:
            while self.is_running:
                # Update simulation (0.1 second real time = time_scale seconds simulation time)
                self.update_simulation(0.1 * time_scale)
                
                # Display leaderboard every 2 seconds
                if int(self.current_time * 10) % 20 == 0:  # Every 2 simulation seconds
                    self.display_leaderboard()
                
                # Check if all agents are finished or DNF
                active_agents = [a for a in self.agents if a.status in [AgentStatus.RACING, AgentStatus.PIT_STOP]]
                if not active_agents:
                    print("\n*** RACE COMPLETED ***")
                    self.display_leaderboard()
                    break
                
                time.sleep(0.1)  # Real-time delay
                
        except KeyboardInterrupt:
            print("\nSimulation interrupted by user")
        finally:
            self.is_running = False

# Example usage and demonstration
def create_formula_e_race():
    """Create a Formula E race simulation"""
    simulator = MobilityEventSimulator(EventType.FORMULA_E, track_length=2.5, total_laps=10)
    
    # Add Formula E teams
    simulator.add_agent("Jaguar Racing", base_speed=85, reliability=0.98)
    simulator.add_agent("Mercedes-EQ", base_speed=87, reliability=0.96)
    simulator.add_agent("Porsche", base_speed=86, reliability=0.97)
    simulator.add_agent("Nissan", base_speed=84, reliability=0.99)
    simulator.add_agent("Audi Sport", base_speed=88, reliability=0.95)
    
    return simulator

def create_motogp_race():
    """Create a MotoGP race simulation"""
    simulator = MobilityEventSimulator(EventType.MOTOGP, track_length=5.4, total_laps=8)
    
    # Add MotoGP riders
    simulator.add_agent("Marc Marquez", base_speed=95, reliability=0.92)
    simulator.add_agent("Fabio Quartararo", base_speed=96, reliability=0.94)
    simulator.add_agent("Francesco Bagnaia", base_speed=97, reliability=0.93)
    simulator.add_agent("Joan Mir", base_speed=94, reliability=0.96)
    
    return simulator

def create_drone_race():
    """Create a drone racing simulation"""
    simulator = MobilityEventSimulator(EventType.DRONE_RACE, track_length=0.8, total_laps=15)
    
    # Add drone pilots
    simulator.add_agent("DRL Champion", base_speed=110, reliability=0.85)
    simulator.add_agent("Rotor Racer", base_speed=108, reliability=0.88)
    simulator.add_agent("FPV Master", base_speed=112, reliability=0.82)
    simulator.add_agent("Sky King", base_speed=105, reliability=0.90)
    
    return simulator

def create_supply_chain_race():
    """Create a supply chain delivery race"""
    simulator = MobilityEventSimulator(EventType.SUPPLY_CHAIN, track_length=50, total_laps=1)
    
    # Add delivery services
    simulator.add_agent("Amazon Logistics", base_speed=65, reliability=0.98)
    simulator.add_agent("FedEx Express", base_speed=68, reliability=0.96)
    simulator.add_agent("UPS Next Day", base_speed=67, reliability=0.97)
    simulator.add_agent("DHL Express", base_speed=69, reliability=0.95)
    
    return simulator

if __name__ == "__main__":
    print("Mobility Event Simulator")
    print("1. Formula E Race")
    print("2. MotoGP Race") 
    print("3. Drone Racing")
    print("4. Supply Chain Delivery Race")
    
    choice = input("Select event type (1-4): ").strip()
    
    if choice == "1":
        simulator = create_formula_e_race()
    elif choice == "2":
        simulator = create_motogp_race()
    elif choice == "3":
        simulator = create_drone_race()
    elif choice == "4":
        simulator = create_supply_chain_race()
    else:
        print("Invalid choice, defaulting to Formula E")
        simulator = create_formula_e_race()
    
    # Run simulation with 5x time acceleration
    simulator.run_simulation(time_scale=25.0)