"""Transparent contextual urgency assessment with negation and emotion separation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class RiskRule:
    dimension: str
    weight: int
    patterns: tuple[str, ...]
    label: str


RISK_RULES: tuple[RiskRule, ...] = (
    # 1. Immediate danger
    RiskRule(
        dimension="immediate_danger",
        weight=38,
        label="Live electrical / fire / explosion hazard",
        patterns=(
            r"\blive\s+(?:11kv\s+)?(?:overhead\s+)?(?:electric\s+)?wire\b",
            r"\bsparking\b",
            r"\bspark\s+aaguthu\b",
            r"\belectrocution\b",
            r"\bcaught\s+fire\b",
            r"\bfire\s+varuthu\b",
            r"\btransformer\s+blast\b",
            r"\bthick\s+smoke\b",
            r"\bgas\s+cylinder\s+leak\b",
            r"தீப்பொறி",
            r"தீப்பிடித்து",
            r"உயிர்\s*ஆபத்து",
            r"चिंगारी",
            r"करंट\s+लगने",
            r"మంటలు",
        ),
    ),
    RiskRule(
        dimension="immediate_danger",
        weight=36,
        label="Structural collapse / severe road accident",
        patterns=(
            r"\bsinkhole\b",
            r"\bcollapsed\b",
            r"\bfell\s+in\b",
            r"\bvizhunthuduchu\b",
            r"\bbrake(?:s)?\s+fail(?:ed)?\b",
            r"\bmounted\s+the\s+divider\b",
            r"\bleaning\s+dangerously\b",
            r"\bhanging\s+on\s+the\s+footboard\b",
            r"ஆழ\s*பள்ளம்",
            r"விபத்து",
            r"பிரேக்\s*பழுதாகி",
            r"ब्रेक\s+फेल",
            r"गहरा\s+गड्ढा",
            r"బ్రేకులు\s+ఫెయిల్",
        ),
    ),
    RiskRule(
        dimension="immediate_danger",
        weight=38,
        label="Active violence / unlawful demolition",
        patterns=(
            r"\barmed\s+gang\s+fight\b",
            r"\bgang\s+fight\b",
            r"\bstone\s+pelting\b",
            r"\btrapped\s+and\s+injured\b",
            r"\bpassengers\s+(?:are\s+)?injured\b",
            r"\billegal\s+bulldozer\s+demolition\b",
            r"\bbulldozer\b",
            r"கும்பல்\s*மோதல்",
            r"கல்வீச்சு",
            r"காயமடைந்துள்ளனர்",
            r"புல்டோசர்",
            r"हिंसक\s+झड़प",
            r"बुलडोजर",
            r"రాళ్ల\s+దాడి",
        ),
    ),
    # 2. Health hazards
    RiskRule(
        dimension="health_hazard",
        weight=38,
        label="Contaminated water / raw sewage biohazard",
        patterns=(
            r"\bsewage\s+(?:water\s+)?(?:is\s+)?mixing\b",
            r"\bdrainage\s+water\s+mix\b",
            r"\bcontaminated\s+(?:foul-smelling\s+)?(?:drinking\s+)?wat(?:er|r)\b",
            r"\bsewage\s+to\s+enter\b",
            r"\braw\s+sewage\b",
            r"\bmedical\s+waste\b",
            r"\bhuman\s+waste\b",
            r"\bbiohazard\b",
            r"\bseeping\s+into\b",
            r"கழிவுநீர்\s*கலந்து",
            r"சாக்கடை\s*நீர்",
            r"மருத்துவக்\s*கழிவு",
            r"नाले\s+का\s+पानी",
            r"मेडिकल\s+कचरा",
            r"మురుగునీరు",
        ),
    ),
    RiskRule(
        dimension="health_hazard",
        weight=28,
        label="Disease outbreak / acute illness",
        patterns=(
            r"\bdengue\b",
            r"\bmalaria\b",
            r"\bfood\s+poisoning\b",
            r"\bvomiting\b",
            r"\bdehydrated\b",
            r"\bhospitalized\b",
            r"\badmit\s+aayirukaanga\b",
            r"\boutbreak\b",
            r"\bnauseous\b",
            r"\bstomach\s+illness\b",
            r"டெங்கு",
            r"வாந்தி",
            r"மருத்துவமனையில்\s*அனுமதி",
            r"डेंगू",
            r"డెంగ్యూ",
        ),
    ),
    RiskRule(
        dimension="health_hazard",
        weight=16,
        label="Vector breeding / sanitation hazard",
        patterns=(
            r"\bmosquito(?:es)?\b",
            r"\bmosqitos\b",
            r"\brotting\s+heaps\b",
            r"\bfoul\s+sewage\b",
            r"\bmissing\b.*\bmanhole\b",
            r"\bmanhole\s+cover\s+is\s+missing\b",
            r"\bmanhole\s+cover\s+vera\s+illa\b",
            r"\bstagnant\s+(?:drain\s+)?water\b",
            r"கொசு",
            r"துர்நாற்றம்",
            r"मैनहोल",
            r"దోమల",
        ),
    ),
    # 3. Vulnerable populations
    RiskRule(
        dimension="vulnerable_population",
        weight=16,
        label="Children / school / infants affected",
        patterns=(
            r"\bschool\b",
            r"\bsch[o]?l\b",
            r"\bchildren\b",
            r"\binfants\b",
            r"\bstudents\b",
            r"\bpasanga\b",
            r"பள்ளி",
            r"குழந்தைகள்",
            r"மாணவர்கள்",
            r"बच्चे",
            r"स्कूल",
            r"పిల్లలు",
            r"స్కూల్",
        ),
    ),
    RiskRule(
        dimension="vulnerable_population",
        weight=16,
        label="Elderly / pregnant / hospital patients affected",
        patterns=(
            r"\belderly\b",
            r"\bsenior\s+citizen(?:s)?\b",
            r"\bold\s+(?:age|people)\b",
            r"\bpregnant\b",
            r"\bwidow\b",
            r"\bhospital\b",
            r"\bhospitl\b",
            r"\bclinic\b",
            r"\bmaternity\b",
            r"\bdialysis\b",
            r"\boxygen\s+concentrators\b",
            r"முதியோர்",
            r"முதியவர்கள்",
            r"மருத்துவமனை",
            r"விதவை",
            r"बुजुर्ग",
            r"अस्पताल",
            r"वृद्ध",
            r"ఆసుపత్రి",
            r"వృద్ధులు",
        ),
    ),
    # 4. Essential service disruption & safety threats
    RiskRule(
        dimension="service_disruption",
        weight=18,
        label="Essential utility / medical / transport disruption",
        patterns=(
            r"\bno\s+(?:municipal\s+)?water\s+supply\b",
            r"\bwater\s+eh\s+varala\b",
            r"\bwater\s+illama\b",
            r"\bpower\s+outage\b",
            r"\bcurrent\s+illa\b",
            r"\bleaving\s+\d+\s+houses\s+completely\s+dry\b",
            r"\bblocking\s+ambulances\b",
            r"\bambulance\s+kooda\b",
            r"\bout\s+of\s+anti-rabies\s+vaccine\b",
            r"\binsulin\s+stock\s+for\b",
            r"\bcancelled\s+for\s+\d+\s+days\b",
            r"\bcancel\s+pannitaanga\b",
            r"\bchain\s+snatching\b",
            r"\beve[- ]?teasing\b",
            r"\bmugging\b",
            r"\bforged\s+patta\b",
            r"\bfake\s+document\b",
            r"\bgarbage\s+has\s+not\s+been\s+collected\b",
            r"\bgarbage\s+lorry\s+varala\b",
            r"\bexposed\s+sharp\s+iron\s+rods\b",
            r"\bencroachment\b",
            r"நிறுத்தப்பட்டுள்ளது",
            r"மின்சாரம்\s*இல்லை",
            r"ரத்து\s*செய்யப்பட்டுள்ளன",
            r"சங்கிலி\s*பறிப்பு",
            r"बिजली\s+गुल",
            r"पानी\s+की\s+सप्लाई\s+बंद",
            r"రద్దు\s+చేయబడ్డాయి",
            r"కరెంట్\s+లేదు",
        ),
    ),
    RiskRule(
        dimension="service_disruption",
        weight=10,
        label="Moderate service / infrastructure degradation",
        patterns=(
            r"\blow\s+water\s+pressure\b",
            r"\bpressure\s+romba\s+kammiya\b",
            r"\bvoltage\s+fluctuations\b",
            r"\bstreet\s+lights?\b",
            r"\beriyala\b",
            r"\bdark\s+at\s+night\b",
            r"\bpotholes?\b",
            r"\bpothols\b",
            r"\bdust\s+and\s+traffic\b",
            r"\bskip\s+the\b.*\bstop\b",
            r"\bwait\s+over\s+45\s+minutes\b",
            r"\bloud\s+dj\b",
            r"\bpending\b",
            r"\bfogging\b",
            r"\broad\s+patch\s+work\b",
            r"\babandoned\s+rusted\s+car\b",
            r"\bhandpump\b",
            r"\bdustbin\b",
            r"\bdesilting\b",
            r"குறைவாக\s*உள்ளது",
            r"குண்டும்\s*குழியுமாக",
            r"தெருவிளக்குகள்\s*எரியவில்லை",
            r"நிலுவையில்",
            r"लंबित",
            r"పెండింగ్",
            r"దోమల\s*ఫాగింగ్",
            r"బస్సులు\s*ఆగడం\s*లేదు",
        ),
    ),
    # 5. Public exposure / scale
    RiskRule(
        dimension="public_exposure",
        weight=10,
        label="High public exposure / multi-household impact",
        patterns=(
            r"\b\d+\s+(?:families|houses|homes|students|residents|perukku)\b",
            r"\barterial\s+road\b",
            r"\bmain\s+road\b",
            r"\brailway\s+gate\b",
            r"\bbus\s+(?:stand|stop|terminus)\b",
            r"\bhundreds\s+of\b",
            r"\bcommuters\b",
            r"பிரதான\s*சாலை",
            r"பேருந்து\s*நிலையம்",
            r"मुख्य\s+सड़क",
        ),
    ),
)

NEGATION_PREFIXES = (
    r"\bno\b",
    r"\bnot\b",
    r"\bwithout\b",
    r"\bnever\b",
    r"\bnone\b",
    r"\bnothing\b",
    r"\bno\s+sign\s+of\b",
    r"\bthere\s+is\s+no\b",
    r"\bnot\s+an\b",
    r"\beverything\s+is\s+safe\b",
    r"\bworking\s+fine\b",
    r"\bis\s+normal\b",
    r"\bin\s+good\s+condition\b",
)

NEGATION_SUFFIXES = (
    r"\billa\b",
    r"\billai\b",
    r"\bethuvum\s+illa\b",
    r"\bproblem\s+um\s+illa\b",
    r"இல்லை",
    r"ஏதும்\s*இல்லை",
    r"नहीं\s+है",
    r"లేదు",
)

EMOTIONAL_PATTERNS = (
    r"\bURGENT\b",
    r"\bEMERGENCY\b",
    r"\bPLEASE\s+HELP\b",
    r"\bIMMEDIATELY\b",
    r"\bRIGHT\s+NOW\b",
    r"\bruining\s+my\s+life\b",
    r"\bbegging\b",
    r"\btotally\s+unacceptable\b",
    r"\bnobody\s+cares\b",
    r"\bromba\s+tension\b",
    r"!{2,}",
)

DURATION_PATTERN = re.compile(
    r"\b(\d+)\s*(hours?|hrs?|days?|weeks?|months?|நாட்களாக|மணி\s*நேர)\b",
    re.IGNORECASE,
)


def _is_negated(text: str, start: int, end: int) -> bool:
    """Check a local context window around a matched span for explicit negation."""
    pre_window = text[max(0, start - 40) : start].lower()
    post_window = text[end : min(len(text), end + 32)].lower()

    # Do not treat "no municipal water supply" or "no water" as negating a hazard;
    # negation only cancels hazard/injury/emergency words.
    matched = text[start:end].lower()
    if any(w in matched for w in ("no municipal water", "out of", "missing")):
        return False

    for pat in NEGATION_PREFIXES:
        if re.search(pat, pre_window, re.IGNORECASE):
            return True
    for pat in NEGATION_SUFFIXES:
        if re.search(pat, post_window, re.IGNORECASE):
            return True
    return False


def _extract_duration_score(text: str) -> tuple[int, str | None]:
    m = DURATION_PATTERN.search(text)
    if not m:
        return 0, None
    val = int(m.group(1))
    unit = m.group(2).lower()
    if "hour" in unit or "hr" in unit or "மணி" in unit:
        pts = 10 if val >= 12 else 5
    elif "day" in unit or "நாட்" in unit:
        pts = 10 if val >= 3 else 5
    elif "week" in unit:
        pts = 8
    else:
        pts = 6
    return pts, m.group(0)


def assess_urgency(text: str) -> dict[str, Any]:
    """Assess petition urgency transparently with evidence phrases, negation, and emotion filtering."""
    triggered_factors: list[dict[str, Any]] = []
    negated_factors: list[dict[str, Any]] = []
    evidence_phrases: list[str] = []
    dimension_scores: dict[str, int] = {
        "immediate_danger": 0,
        "health_hazard": 0,
        "vulnerable_population": 0,
        "service_disruption": 0,
        "duration_severity": 0,
        "public_exposure": 0,
    }

    for rule in RISK_RULES:
        for pat in rule.patterns:
            m = re.search(pat, text, re.IGNORECASE)
            if not m:
                continue
            phrase = text[m.start() : m.end()]
            if _is_negated(text, m.start(), m.end()):
                negated_factors.append(
                    {
                        "dimension": rule.dimension,
                        "label": rule.label,
                        "phrase": phrase,
                        "reason": "Negated in local context (0 risk added)",
                    }
                )
            else:
                # Cap each dimension so multiple synonyms in the same rule don't double-count
                prev = dimension_scores[rule.dimension]
                dimension_scores[rule.dimension] = max(prev, rule.weight)
                triggered_factors.append(
                    {
                        "dimension": rule.dimension,
                        "label": rule.label,
                        "weight": rule.weight,
                        "phrase": phrase,
                    }
                )
                if phrase not in evidence_phrases:
                    evidence_phrases.append(phrase)
            break  # one match per rule

    dur_pts, dur_phrase = _extract_duration_score(text)
    if dur_pts > 0 and dur_phrase:
        dimension_scores["duration_severity"] = dur_pts
        triggered_factors.append(
            {
                "dimension": "duration_severity",
                "label": "Prolonged incident duration",
                "weight": dur_pts,
                "phrase": dur_phrase,
            }
        )
        if dur_phrase not in evidence_phrases:
            evidence_phrases.append(dur_phrase)

    emotional_cues: list[str] = []
    for ep in EMOTIONAL_PATTERNS:
        for m in re.finditer(ep, text):
            cue = text[m.start() : m.end()]
            if cue not in emotional_cues:
                emotional_cues.append(cue)

    # Explicit "not an emergency" / "no danger" dampener
    dampened = bool(
        re.search(
            r"\b(?:not\s+an\s+emergency|no\s+danger\s+to\s+life|everything\s+is\s+safe|entha\s+complaint\s+um\s+illa|entha\s+problem\s+um\s+illa)\b",
            text,
            re.IGNORECASE,
        )
    )

    raw_score = sum(dimension_scores.values())
    if dampened:
        raw_score = min(raw_score, 10)

    total_score = max(0, min(100, raw_score))

    if total_score >= 58 or dimension_scores["immediate_danger"] >= 36:
        level = "Critical"
    elif total_score >= 32:
        level = "High"
    elif total_score >= 10:
        level = "Medium"
    else:
        level = "Low"

    return {
        "urgency": level,
        "risk_score": total_score,
        "dimension_scores": dimension_scores,
        "triggered_factors": triggered_factors,
        "negated_factors": negated_factors,
        "emotional_cues": emotional_cues,
        "evidence_phrases": evidence_phrases[:8],
        "emotion_separated": len(emotional_cues) > 0,
    }
