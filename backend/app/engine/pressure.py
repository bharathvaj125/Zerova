"""Resource pressure, status and impact score (Master Plan section 06, work split page 3)."""
from typing import Optional

from ..constants import BREACH_AT, SCORE_POINTS, WARNING_AT


def pressure(demand: Optional[float], limit: Optional[float]) -> Optional[float]:
    if demand is None or limit is None or limit <= 0:
        return None
    return demand / limit


def status(p: Optional[float]) -> str:
    if p is None:
        return "unknown"
    if p >= BREACH_AT:
        return "breach"
    if p >= WARNING_AT:
        return "warning"
    return "ok"


def resource_score(p: Optional[float]) -> Optional[float]:
    """Piecewise-linear: p<=0.5 -> 100, 0.8 -> 60, 1.0 -> 30, >=1.2 -> 0."""
    if p is None:
        return None
    pts = SCORE_POINTS
    if p <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if p <= x1:
            return y0 + (y1 - y0) * (p - x0) / (x1 - x0)
    return pts[-1][1]


def overall_score(scores: list[Optional[float]]) -> Optional[float]:
    known = [s for s in scores if s is not None]
    return min(known) if known else None


def verdict(statuses: list[str], land_route: Optional[str] = None, anything_to_confirm: bool = False) -> str:
    if "breach" in statuses or land_route == "not_permitted":
        return "reject"
    if "unknown" in statuses:
        return "unconfirmed"
    if "warning" in statuses or anything_to_confirm or land_route == "to_confirm":
        return "conditional"
    return "approve"
