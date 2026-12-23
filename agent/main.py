from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from copilotkit import LangGraphAGUIAgent
from fastapi import FastAPI

from agent import graph
from cv_extraction import router as cv_router

from matching import router as match_router

from interview import router as interview_router



app = FastAPI()
app.include_router(cv_router)
app.include_router(match_router)
app.include_router(interview_router)

# --- Compteur ---
counter = {"value": 0}


@app.get("/counter")
def get_counter():
    return counter


@app.post("/counter/increment")
def increment():
    counter["value"] += 1
    return counter


@app.post("/counter/decrement")
def decrement():
    counter["value"] -= 1
    return counter


# --- Agent IA (protocole AG-UI) ---
add_langgraph_fastapi_endpoint(
    app=app,
    agent=LangGraphAGUIAgent(
        name="default",
        description="Assistant IA du CRM",
        graph=graph,
    ),
    path="/agent",
)