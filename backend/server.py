import os
import logging

from core import client, db  # noqa: F401  (loads env first)
from fastapi import FastAPI, APIRouter
from starlette.middleware.cors import CORSMiddleware

import routes_auth
import routes_profile
import routes_campaigns
import routes_deals
import routes_chat
import routes_ai
import routes_admin
import routes_misc
import routes_payments
import places
from seed import run_seed

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")

app = FastAPI(title="RayCollab API")
health = APIRouter(prefix="/api")


@health.get("/")
async def root():
    return {"service": "RayCollab", "status": "ok"}


for r in (health, routes_auth.router, routes_profile.router, routes_campaigns.router, routes_deals.router,
          routes_chat.router, routes_ai.router, routes_admin.router, routes_misc.router, routes_payments.router, places.router):
    app.include_router(r)

origins = [os.environ["FRONTEND_URL"]] + [o.strip() for o in os.environ["CORS_ORIGINS"].split(",") if o.strip() and o.strip() != "*"]
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    await run_seed()


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
