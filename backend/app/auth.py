"""Accounts, sign-in and role checks. Every rule about who may see or do what is enforced here and in main.py;
the web app only hides what the server would refuse anyway.

Roles
  company    gets site advice and previews the impact; it does not apply through this platform
  authority  enters requests received offline and is the only role that can see or decide them
  public     sees district information only
  analyst    sees district comparisons only

Anyone can create a company or public account. Authority and analyst accounts are not self-service.
Passwords are stored as salted PBKDF2 hashes. Sessions are signed tokens that expire.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import Depends, Header, HTTPException

from . import store
from .data_loader import load
from .schemas import SignUp, User

TOKEN_HOURS = 12
ITERATIONS = 200_000
MAX_FAILURES, FAILURE_WINDOW_S = 8, 300
_failures: dict[str, deque] = defaultdict(deque)


def demo_enabled() -> bool:
    return os.environ.get("ZEROVA_DEMO", "on").lower() not in ("off", "0", "false")


def hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return f"{salt.hex()}${digest.hex()}"


def check_password(password: str, stored: str) -> bool:
    salt, _ = stored.split("$", 1)
    return hmac.compare_digest(hash_password(password, bytes.fromhex(salt)), stored)


def demo_accounts() -> list[dict]:
    """Shared demo logins. They are public by design and listed on the sign-in screen."""
    return load("users.json") if demo_enabled() else []


def seed() -> None:
    for account in demo_accounts():
        if store.get_user(account["username"]) is None:
            store.add_user(User(username=account["username"], role=account["role"], name=account["name"],
                                organisation=account.get("organisation"), district_id=account.get("district_id"),
                                demo=True), hash_password(account["password"]))


# ---------------------------------------------------------------- tokens
def _secret() -> bytes:
    configured = os.environ.get("ZEROVA_SECRET")
    return configured.encode() if configured else bytes.fromhex(store.setting("secret", lambda: secrets.token_hex(32)))


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def issue_token(user: User) -> str:
    body = _b64(json.dumps({"u": user.username, "exp": int(time.time()) + TOKEN_HOURS * 3600}).encode())
    return f"{body}.{_b64(hmac.new(_secret(), body.encode(), hashlib.sha256).digest())}"


def _read_token(token: str) -> Optional[str]:
    try:
        body, signature = token.split(".", 1)
        expected = _b64(hmac.new(_secret(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected):
            return None
        data = json.loads(_unb64(body))
        return data["u"] if data["exp"] > time.time() else None
    except (ValueError, KeyError, TypeError):
        return None


# ---------------------------------------------------------------- sign in and sign up
def sign_in(username: str, password: str) -> User:
    name = username.strip().lower()
    recent = _failures[name]
    while recent and recent[0] < time.time() - FAILURE_WINDOW_S:
        recent.popleft()
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "Too many wrong attempts. Wait a few minutes and try again.")
    found = store.get_user(name)
    if found is None or not check_password(password, found[1]):
        recent.append(time.time())
        raise HTTPException(401, "Wrong username or password")
    recent.clear()
    return found[0]


def sign_up(body: SignUp) -> User:
    name = body.username.strip().lower()
    if store.get_user(name) is not None:
        raise HTTPException(409, "That username is taken")
    organisation = (body.organisation or "").strip() or None
    if body.role == "company":
        if not organisation or len(organisation) < 2:
            raise HTTPException(422, "Enter your company name")
        # one company name belongs to one account, so nobody can send requests in another company's name
        if store.organisation_taken(organisation):
            raise HTTPException(409, "A company account with that name already exists")
    user = User(username=name, role=body.role, name=body.name.strip(),
                organisation=organisation if body.role == "company" else None, district_id=body.district_id)
    store.add_user(user, hash_password(body.password))
    return user


# ---------------------------------------------------------------- dependencies for the API
def current_user(authorization: Optional[str] = Header(default=None)) -> User:
    username = _read_token(authorization[7:]) if authorization and authorization.startswith("Bearer ") else None
    found = store.get_user(username) if username else None
    if found is None:
        raise HTTPException(401, "Sign in to continue")
    return found[0]


def require(*roles: str):
    def check(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(403, "Your account does not have access to this")
        return user

    return check
