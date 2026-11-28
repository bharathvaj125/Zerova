"""Plain-language explanation of fix options.

explain()  - instant template text for each option (always available, used by /api/optimise).
advise()   - AI-written advice for the authority, from the engine's own JSON (used by /api/suggest).
             Uses Claude via the official Anthropic SDK when credentials are configured
             (ANTHROPIC_API_KEY, or set ZEROVA_AI=on with another Anthropic credential).
             The model only explains; every number comes from the engine. Falls back to the
             template if the AI is off, unreachable or refuses.
"""
import json
import os

NAMES = {"grid_mw": "grid power", "freshwater_mld": "freshwater", "reclaimed_mld": "treated water", "land_ha": "land"}
MODEL = os.environ.get("ZEROVA_AI_MODEL", "claude-opus-5-5")

SYSTEM = (
    "You advise a government planning authority in Telangana, India, on whether to approve a proposed data centre. "
    "You receive JSON from a calculation engine: the proposal, its resource checks (pressure = share of the regional "
    "limit after the project; 0.8 is the warning line, 1.0 is a breach), and the fix options the engine found. "
    "Write for a non-technical official. Use only numbers that appear in the JSON, rounded sensibly; never invent "
    "capacities, distances, costs or sources. Say clearly when limits are simulated or unknown. "
    "Structure: one sentence on the problem, then the best option and why, then what the authority should confirm "
    "with the utility or water board before approving. Plain text, no markdown, under 130 words."
)


def explain(option) -> str:
    parts = []
    for c in option.checks:
        if c.pressure_after is None:
            parts.append(f"{NAMES[c.resource]} limit unknown")
        else:
            parts.append(f"{NAMES[c.resource]} at {c.pressure_after * 100:.1f}% of its limit")
    verdict = {"approve": "can be approved", "conditional": "can be approved with conditions"}.get(option.verdict, option.verdict)
    return (f"{'; '.join(option.changes)}. With this change the proposal {verdict} "
            f"(score {option.score:.0f}/100): {', '.join(parts)}.")


def ai_enabled() -> bool:
    flag = os.environ.get("ZEROVA_AI", "").lower()
    if flag in ("off", "0", "false"):
        return False
    return bool(os.environ.get("ANTHROPIC_API_KEY")) or flag in ("on", "1", "true")


def _template_advice(sim, options) -> str:
    if sim.verdict == "reject" and not any(c.status == "breach" for c in sim.checks):
        text = "This site is rejected because its land zoning does not permit a data centre. No design change can fix that."
        if options:
            text += f" Option for another area: {options[0].label.lower()}. A permitted site there still has to be chosen."
        return text
    if not options:
        return ("No combination of cooling, treated water, size, phasing or nearby areas passes every known limit. "
                "Consider a different region or a much smaller facility.")
    best = options[0]
    names = NAMES.get(sim.binding, sim.binding or "a resource")
    label = best.label[0].lower() + best.label[1:]
    return (f"The proposal would push {names} past its limit (score {sim.score:.0f}/100, {sim.verdict}). "
            f"Best option: {label}, which brings the score to {best.score:.0f}/100 ({best.verdict}). "
            "Limits shown are simulated for the demo; confirm grid and water allocations with TSTRANSCO and "
            "HMWSSB before approval.")


def advise(sim, options) -> dict:
    """Returns {"text", "source": "ai"|"template", "model"}."""
    fallback = {"text": _template_advice(sim, options), "source": "template", "model": None}
    if not ai_enabled():
        return fallback
    try:
        import anthropic
    except ImportError:
        return fallback
    payload = {
        "proposal": sim.proposal.model_dump(),
        "verdict": sim.verdict, "score": sim.score, "binding_resource": sim.binding,
        "checks": [c.model_dump() for c in sim.checks],
        "people_equivalent_water": sim.people_equivalent,
        "notes": sim.notes,
        "fix_options": [{"changes": o.changes, "score": o.score, "verdict": o.verdict,
                         "checks": [{"resource": c.resource, "pressure_after": c.pressure_after, "status": c.status}
                                    for c in o.checks]} for o in options],
    }
    try:
        client = anthropic.Anthropic(timeout=30.0, max_retries=1)
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=2000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            system=SYSTEM,
            messages=[{"role": "user", "content": json.dumps(payload, default=str)}],
        )
    except anthropic.APIConnectionError:
        return fallback
    except anthropic.APIStatusError:
        return fallback
    if response.stop_reason == "refusal":
        return fallback
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    return {"text": text, "source": "ai", "model": response.model} if text else fallback
