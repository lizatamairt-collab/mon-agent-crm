from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from copilotkit import LangGraphAGUIAgent
from fastapi import FastAPI

from agent import graph
from cv_extraction import router as cv_router
from interview import router as interview_router
from matching import router as match_router
from security import AgentAuthMiddleware
from rag import router as rag_router

app = FastAPI()
app.add_middleware(AgentAuthMiddleware)
app.include_router(cv_router)
app.include_router(match_router)
app.include_router(interview_router)
app.include_router(rag_router)

# --- Compteur (Partie 2 du TP) ---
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


# --- Agent IA (protocole AG-UI), joignable uniquement via Django ---
add_langgraph_fastapi_endpoint(
    app=app,
    agent=LangGraphAGUIAgent(
        name="default",
        description="Assistant RH",
        graph=graph,
    ),
    path="/agent",
)