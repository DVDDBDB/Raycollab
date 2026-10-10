import os
import secrets
from datetime import timedelta
from typing import Literal

import bcrypt
import httpx
import jwt
from fastapi import APIRouter, Request, Response, HTTPException, Depends
from pydantic import BaseModel, EmailStr, Field

from core import (db, now, now_iso, new_id, insert, parse_dt, clean, USER_SAFE, NO_ID, JWT_ALGORITHM,
                  get_current_user, client_ip, rate_limit, logger)

router = APIRouter(prefix="/api/auth", tags=["auth"])
COOKIE = {"httponly": True, "secure": True, "samesite": "none", "path": "/"}


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password, hashed):
    return bcrypt.checkpw(password.encode(), hashed.encode())


def _token(payload, delta):
    payload = {**payload, "exp": now() + delta}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


def set_auth_cookies(response, user_id, email):
    access = _token({"sub": user_id, "email": email, "type": "access"}, timedelta(minutes=15))
    refresh = _token({"sub": user_id, "type": "refresh"}, timedelta(days=7))
    response.set_cookie("access_token", access, max_age=900, **COOKIE)
    response.set_cookie("refresh_token", refresh, max_age=604800, **COOKIE)
    return access


def new_user_doc(email, name, role, provider, picture=None, password_hash=None):
    return {
        "id": new_id("user"), "email": email, "name": name, "role": role, "auth_provider": provider,
        "password_hash": password_hash, "picture": picture, "onboarded": False, "status": "active",
        "verified": False, "verification": {}, "is_demo": False, "location": None, "languages": [],
        "timezone": None, "profile": {}, "warnings": 0, "terms_accepted_at": now_iso(),
        "privacy": {"profile_public": True, "show_city": True, "location_detection": False},
        "created_at": now_iso(),
    }


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    role: Literal["brand", "creator", "agency"]
    accept_terms: bool


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


@router.post("/register")
async def register(body: RegisterIn, request: Request, response: Response):
    rate_limit(f"register:{client_ip(request)}", 10, 3600)
    if not body.accept_terms:
        raise HTTPException(422, "Please accept the Terms and Privacy Policy")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "An account with this email already exists")
    doc = new_user_doc(email, body.name.strip(), body.role, "email", password_hash=hash_password(body.password))
    await insert("users", doc)
    token = set_auth_cookies(response, doc["id"], email)
    created = await db.users.find_one({"id": doc["id"]}, USER_SAFE)
    return {"user": clean(created), "access_token": token}


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    email = body.email.lower()
    ident = f"{client_ip(request)}:{email}"
    att = await db.login_attempts.find_one({"identifier": ident}, NO_ID)
    if att and att.get("count", 0) >= 5:
        if parse_dt(att["last"]) > now() - timedelta(minutes=15):
            raise HTTPException(429, "Too many failed attempts. Please try again in 15 minutes.")
        await db.login_attempts.delete_one({"identifier": ident})
    user = await db.users.find_one({"email": email}, NO_ID)
    if not user or not user.get("password_hash") or not verify_password(body.password, user["password_hash"]):
        await db.login_attempts.update_one({"identifier": ident}, {"$inc": {"count": 1}, "$set": {"last": now()}}, upsert=True)
        raise HTTPException(401, "Invalid email or password")
    if user.get("status") == "suspended":
        raise HTTPException(403, "Your account is suspended. Please contact support.")
    await db.login_attempts.delete_one({"identifier": ident})
    token = set_auth_cookies(response, user["id"], email)
    return {"user": clean(user), "access_token": token}


@router.post("/logout")
async def logout(request: Request, response: Response):
    st = request.cookies.get("session_token")
    if st:
        await db.user_sessions.delete_one({"session_token": st})
    for name in ("access_token", "refresh_token", "session_token"):
        response.delete_cookie(name, path="/", secure=True, samesite="none")
    return {"ok": True}


@router.get("/me")
async def me(user=Depends(get_current_user)):
    return user


@router.post("/refresh")
async def refresh(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(401, "No refresh token")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid refresh token")
    if payload.get("type") != "refresh":
        raise HTTPException(401, "Invalid token type")
    user = await db.users.find_one({"id": payload["sub"]}, USER_SAFE)
    if not user or user.get("status") == "suspended":
        raise HTTPException(401, "User not available")
    access = _token({"sub": user["id"], "email": user["email"], "type": "access"}, timedelta(minutes=15))
    response.set_cookie("access_token", access, max_age=900, **COOKIE)
    return {"access_token": access}


class GoogleIn(BaseModel):
    session_id: str = Field(min_length=4, max_length=500)


@router.post("/google/session")
async def google_session(body: GoogleIn, response: Response):
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                        headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Google sign-in failed. Please try again.")
    data = r.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email}, USER_SAFE)
    if not user:
        doc = new_user_doc(email, data.get("name") or email.split("@")[0], None, "google", data.get("picture"))
        await insert("users", doc)
        user = await db.users.find_one({"id": doc["id"]}, USER_SAFE)
    elif not user.get("picture") and data.get("picture"):
        await db.users.update_one({"id": user["id"]}, {"$set": {"picture": data["picture"]}})
    if user.get("status") == "suspended":
        raise HTTPException(403, "Your account is suspended. Please contact support.")
    await insert("user_sessions", {"user_id": user["id"], "session_token": data["session_token"],
                                   "expires_at": now() + timedelta(days=7), "created_at": now()})
    response.set_cookie("session_token", data["session_token"], max_age=7 * 24 * 3600, **COOKIE)
    return {"user": clean(user)}


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)


class ChangeIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/forgot-password")
async def forgot_password(body: ForgotIn, request: Request):
    rate_limit(f"forgot:{client_ip(request)}", 5, 3600)
    user = await db.users.find_one({"email": body.email.lower()}, NO_ID)
    if user and user.get("password_hash"):
        token = secrets.token_urlsafe(32)
        await insert("password_reset_tokens", {"token": token, "user_id": user["id"], "used": False,
                                               "expires_at": now() + timedelta(hours=1)})
        logger.info("Password reset link for %s: /reset-password?token=%s", user["email"], token)
    return {"ok": True, "message": "If an account exists for this email, a reset link has been generated."}


@router.post("/reset-password")
async def reset_password(body: ResetIn):
    rec = await db.password_reset_tokens.find_one({"token": body.token}, NO_ID)
    if not rec or rec.get("used") or parse_dt(rec["expires_at"]) < now():
        raise HTTPException(400, "This reset link is invalid or has expired")
    await db.users.update_one({"id": rec["user_id"]}, {"$set": {"password_hash": hash_password(body.password)}})
    await db.password_reset_tokens.update_one({"token": body.token}, {"$set": {"used": True}})
    return {"ok": True}


@router.post("/change-password")
async def change_password(body: ChangeIn, user=Depends(get_current_user)):
    full = await db.users.find_one({"id": user["id"]}, NO_ID)
    if not full.get("password_hash") or not verify_password(body.current_password, full["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    return {"ok": True}
