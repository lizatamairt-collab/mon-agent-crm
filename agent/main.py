from fastapi import FastAPI

app = FastAPI()

# Le compteur est stocké en mémoire côté backend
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