from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from app.core.config import settings
from app.api.routes import sessions, analysis, visualizations

app = FastAPI(
    title="F1 Analytics API",
    description="Comprehensive Formula 1 data analysis API",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_HOSTS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(sessions.router, prefix="/api/v1/sessions", tags=["sessions"])
app.include_router(analysis.router, prefix="/api/v1/analysis", tags=["analysis"])
app.include_router(visualizations.router, prefix="/api/v1/visualizations", tags=["visualizations"])

@app.get("/", response_class=HTMLResponse)
async def root():
    return """
    <html>
        <head>
            <title>F1 Analytics API</title>
        </head>
        <body>
            <h1>🏎️ F1 Analytics API</h1>
            <p>Welcome to the F1 Analytics API! Check out the <a href="/docs">API documentation</a>.</p>
        </body>
    </html>
    """

@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "f1-analytics-api"}