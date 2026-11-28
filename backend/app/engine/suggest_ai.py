"""Plain-language explanation of a fix option.

Template text today. TODO (Bharathvaj): call an LLM with the option JSON and instruct it to use
only numbers present in that JSON; keep this template as the offline fallback.
"""
NAMES = {"grid_mw": "grid power", "freshwater_mld": "freshwater", "reclaimed_mld": "treated water", "land_ha": "land"}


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
