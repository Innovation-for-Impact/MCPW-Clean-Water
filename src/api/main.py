import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from src.api.middleware import RequestLoggingMiddleware
from src.api.rate_limit import limiter
from src.api.routes import (
    auth,
    contacts,
    events,
    health,
    incidents,
    layers,
    lookup,
    rules,
    webhooks,
)
from src.logging_config import setup_logging
from src.services.events import retry_pending_deliveries

logger = logging.getLogger(__name__)

setup_logging()

WEBHOOK_RETRY_INTERVAL = int(os.environ.get("WEBHOOK_RETRY_INTERVAL", "60"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(_webhook_retry_loop())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


async def _webhook_retry_loop():
    while True:
        await asyncio.sleep(WEBHOOK_RETRY_INTERVAL)
        try:
            retried = await retry_pending_deliveries()
            if retried:
                logger.info("Retried %d pending webhook deliveries", retried)
        except Exception:
            logger.exception("Webhook retry loop error")


app = FastAPI(
    title="MCPW Clean Water API",
    description="Backend API for the Macomb County Public Works Clean Water incident response system.",
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

_default_origins = ["http://localhost:3000", "http://localhost:5173"]
_cors_origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()] or _default_origins

app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count"],
)

app.include_router(health.router, tags=["Health"])
app.include_router(auth.router, tags=["Auth"])
app.include_router(lookup.router, tags=["Lookup"])
app.include_router(incidents.router, tags=["Incidents"])
app.include_router(events.router, tags=["Events"])
app.include_router(webhooks.router, tags=["Webhooks"])
app.include_router(contacts.router, tags=["Contacts"])
app.include_router(rules.router, tags=["Rules"])
app.include_router(layers.router, tags=["Layers"])
