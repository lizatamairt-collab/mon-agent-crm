import contextvars
import os
import secrets

from starlette.responses import JSONResponse

current_token = contextvars.ContextVar("current_token", default="")
current_role = contextvars.ContextVar("current_role", default="")


class AgentAuthMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/agent"):
            headers = {k.decode().lower(): v.decode() for k, v in scope["headers"]}
            expected = os.getenv("INTERNAL_API_KEY", "")
            given = headers.get("x-internal-key", "")
            if not expected or not secrets.compare_digest(given.encode(), expected.encode()):
                response = JSONResponse({"detail": "Clé interne invalide"}, status_code=401)
                await response(scope, receive, send)
                return
            current_token.set(headers.get("x-user-token", ""))
            current_role.set(headers.get("x-user-role", ""))
        await self.app(scope, receive, send)