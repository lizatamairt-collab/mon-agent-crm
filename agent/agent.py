import os

from dotenv import load_dotenv
from langchain_core.messages import SystemMessage
from langchain_litellm import ChatLiteLLM
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph

from copilotkit import CopilotKitState

load_dotenv()

# 1. Le LLM, créé via LiteLLM (fournisseur et modèle viennent du .env)
llm = ChatLiteLLM(
    model=os.getenv("LLM_MODEL", "groq/qwen/qwen3.8-27b"),
    temperature=0.2,
    
)


# 2. L'état du graphe : contient la liste des messages
class AgentState(CopilotKitState):
    pass


# 3. Le noeud "llm" : envoie les messages au modèle, ajoute sa réponse
def call_llm(state: AgentState):
    system = SystemMessage(
        content="Tu es un assistant utile. Réponds en français, de façon claire et concise."
    )
    response = llm.invoke([system] + state["messages"])
    return {"messages": [response]}


# 4. Le graphe : START -> llm -> END
builder = StateGraph(AgentState)
builder.add_node("llm", call_llm)
builder.add_edge(START, "llm")
builder.add_edge("llm", END)

# Le checkpointer garde la mémoire de la conversation (nécessaire pour AG-UI)
graph = builder.compile(checkpointer=MemorySaver())