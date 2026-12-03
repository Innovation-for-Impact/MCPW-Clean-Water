"""Seed notification rules from Macomb County spill response protocol documents.

Sources:
- Draft Stormwater Spill Response Protocol (01.08.2018) — notification checklist,
  Tables 1-4 (MCPWO staff, emergency response, immediate/follow-up, commissioners)
- MCPWO Spill Response Contact Cards (180522_Spill_Response_Cards.docx) — SSO contacts
- Red Run Drain Spill Response (20260928, Sept 2026) — intercounty, site access, contractors

Rules define which contacts are triggered based on jurisdiction type,
material, and spill size. Priority (lower = more urgent) controls
sort order in response panels.

Usage: DATABASE_URL=... python -m scripts.seed_rules
Must run after seed_contacts.py (rules reference contact IDs).
"""

import asyncio

from sqlalchemy import select, text

from src.models.contact import Contact
from src.models.database import async_session_factory, engine
from src.models.rule import Rule

# Rules: (jurisdiction_type, material, size_threshold, contact_agency_substr,
#          required, deadline, priority, legal_citation)
# contact_id is resolved at runtime from the agency substring.
SEED_RULES = [
    # ══════════════════════════════════════════════════════════════════════
    # TIER 1 — IMMEDIATE COUNTY RESPONSE (Protocol Section 6.2)
    # "All calls directed to Environmental Engineer who will make a
    #  determination on any site actions needed."
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "Emergency Hotline",
        "required": True,
        "deadline": "Immediate",
        "priority": 1,
        "legal_citation": "Michigan Drain Code Section 280.423",
        "notes": "Primary clearing house — always first call (Protocol Section 2)",
    },
    {
        "jurisdiction_type": "county",
        "contact_agency": "Environmental Engineer",
        "required": True,
        "deadline": "Immediate",
        "priority": 2,
        "notes": "Lead responder; makes determination on site actions (Protocol Section 5.2)",
    },
    {
        "jurisdiction_type": "county",
        "contact_agency": "Construction Engineer",
        "required": True,
        "deadline": "Immediate",
        "priority": 3,
        "notes": "Backup if Environmental Engineer unavailable (Protocol Section 5.3)",
    },
    # SSO-specific — Protocol checklist: "If impacting wastewater system,
    # notify the Operations and Flow Manager"
    {
        "jurisdiction_type": "county",
        "material": "sewage",
        "contact_agency": "Operations/Flow Manager",
        "required": True,
        "deadline": "Immediate",
        "priority": 4,
        "notes": "SSO response lead; notify for sewage/sanitary sewer overflows (Protocol Section 6.2 checklist)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 2 — LOCAL MUNICIPAL RESPONSE (Protocol Table 3 + checklist)
    # "Contact the Municipality affected" and "Local Fire Department"
    # ══════════════════════════════════════════════════════════════════════
    # Municipal DPW — name variants across municipalities
    # match_all: create a rule for EVERY contact matching the substring,
    # so each municipality's DPW gets its own rule and jurisdiction_id filtering works.
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "DPW",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
        "notes": "Protocol Table 3 — municipal DPW contacts",
    },
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Public Services",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
        "notes": "Chesterfield Twp renamed DPW to Public Services",
    },
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Public Works",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
    },
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Water and Sewer",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
    },
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Water Department",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
    },
    # Municipal DPS (Department of Public Service) — Warren, New Baltimore
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "DPS",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
        "notes": "Warren and New Baltimore use 'DPS' instead of 'DPW'",
    },
    # Municipal Spill Response Team — Warren has a dedicated team
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Spill Response Team",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 10,
        "notes": "Warren dedicated spill response (Red Run Spill Response, Sept 2026)",
    },
    # Municipal fire departments — Protocol checklist: "Local Fire Department"
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Fire Department",
        "match_all": True,
        "required": True,
        "deadline": "Immediate",
        "priority": 11,
        "notes": "Protocol checklist — notify Local Fire Department",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 3 — FEDERAL SHORELINE / NAVIGABLE WATERS
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "shoreline",
        "contact_agency": "Coast Guard",
        "required": True,
        "deadline": "Immediate",
        "priority": 15,
        "legal_citation": "33 CFR 153",
        "notes": "Oil/hazmat on Lake St. Clair and navigable Clinton River",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 4 — INTERCOUNTY / SUBWATERSHED (Red Run Spill Response, Sept 2026)
    # Red Run Drain is intercounty (Oakland/Macomb); Oakland County WRC
    # manages upstream GWK Drain.
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "subwatershed",
        "contact_agency": "Oakland County Water Resources Commissioner (OCWRC)",
        "required": True,
        "deadline": "Immediate",
        "priority": 20,
        "notes": "Intercounty drain coordination — Red Run/GWK (Red Run Spill Response, Sept 2026)",
    },
    {
        "jurisdiction_type": "subwatershed",
        "contact_agency": "Oakland County Water Resources Commissioner — Emergency",
        "required": True,
        "deadline": "Immediate",
        "priority": 21,
        "notes": "OCWRC after-hours emergency line (Red Run Spill Response, Sept 2026)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 5 — STATE REGULATORY
    # Protocol checklist: "Contact MDEQ" and "After hours, notify PEAS"
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "EGLE — Pollution Emergency",
        "required": True,
        "deadline": "Immediate",
        "priority": 50,
        "legal_citation": "Michigan Part 5 Rules (MCL 324.3111a)",
        "notes": "Protocol checklist — PEAS notification for all spills to water",
    },
    {
        "jurisdiction_type": "shoreline",
        "material": "oil_fuel",
        "contact_agency": "National Response Center",
        "required": True,
        "deadline": "Immediate",
        "priority": 51,
        "legal_citation": "CWA Section 311; 40 CFR 302.4",
    },
    {
        "jurisdiction_type": "shoreline",
        "material": "chemical_hazmat",
        "contact_agency": "National Response Center",
        "required": True,
        "deadline": "Immediate",
        "priority": 51,
        "legal_citation": "40 CFR 302.4 (CERCLA RQ)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 6 — FEDERAL EPA (CERCLA thresholds)
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "material": "oil_fuel",
        "size_threshold": 25.0,
        "contact_agency": "EPA Region 5",
        "required": True,
        "deadline": "Per CERCLA schedule",
        "priority": 60,
        "legal_citation": "40 CFR 302 (CERCLA reportable quantity: 25 gal petroleum)",
    },
    {
        "jurisdiction_type": "county",
        "material": "chemical_hazmat",
        "contact_agency": "EPA Region 5",
        "required": True,
        "deadline": "Per CERCLA schedule",
        "priority": 60,
        "legal_citation": "40 CFR 302 (CERCLA)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 7 — COUNTY REGULATORY FOLLOW-UP
    # Protocol checklist: "Macomb County Health Department"
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "Health Department",
        "required": True,
        "deadline": "24 hours",
        "priority": 70,
        "notes": "Protocol checklist — notify Health Department",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 8 — SITE ACCESS & UTILITY (Red Run Spill Response, Sept 2026)
    # Contacts needed for physical access to drain crossings.
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "South Macomb Disposal",
        "required": True,
        "deadline": "As needed for site access",
        "priority": 80,
        "notes": "Gate access — Sterling Relief / Metro Parkway sites (Red Run Spill Response, Sept 2026)",
    },
    {
        "jurisdiction_type": "municipality",
        "contact_agency": "Huron Academy",
        "required": True,
        "deadline": "As needed for site access",
        "priority": 81,
        "notes": "Gate access — Red Run Crossing 16 at Metro Parkway (Red Run Spill Response, Sept 2026)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 9 — CLEANUP CONTRACTORS (Protocol Table 2 / Red Run p.2)
    # "Notify the closest Emergency Response Team"
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "Marine Pollution Control",
        "required": True,
        "deadline": "As directed by Environmental Engineer",
        "priority": 85,
        "notes": "Cleanup contractor (Protocol Table 2; Red Run Spill Response, Sept 2026)",
    },
    {
        "jurisdiction_type": "county",
        "contact_agency": "Deotsch Environmental",
        "required": True,
        "deadline": "As directed by Environmental Engineer",
        "priority": 85,
        "notes": "Cleanup contractor (Protocol Table 2; Red Run Spill Response, Sept 2026)",
    },
    {
        "jurisdiction_type": "county",
        "contact_agency": "Mersino Dewatering",
        "required": True,
        "deadline": "As directed by Environmental Engineer",
        "priority": 85,
        "notes": "Dewatering contractor (Protocol Table 2; Red Run Spill Response, Sept 2026)",
    },
    {
        "jurisdiction_type": "county",
        "contact_agency": "Clean Harbors",
        "required": True,
        "deadline": "As directed by Environmental Engineer",
        "priority": 85,
        "notes": "Cleanup contractor (Protocol Table 2; Red Run Spill Response, Sept 2026)",
    },
    # ══════════════════════════════════════════════════════════════════════
    # TIER 10 — STATE WRITTEN FOLLOW-UP
    # Protocol: "written follow-up" to EGLE District office
    # ══════════════════════════════════════════════════════════════════════
    {
        "jurisdiction_type": "county",
        "contact_agency": "EGLE — District 11",
        "required": True,
        "deadline": "Written follow-up within 10 days",
        "priority": 90,
        "legal_citation": "Michigan Part 5 Rules",
        "notes": "Protocol Table 3 — written follow-up after PEAS notification",
    },
]


async def main():
    async with async_session_factory() as session:
        result = await session.execute(text("SELECT COUNT(*) FROM rules"))
        count = result.scalar()
        if count > 0:
            print(f"rules table already has {count} rows, skipping seed")
            print("  To re-seed, delete existing rows first")
            await engine.dispose()
            return

        contacts_result = await session.execute(select(Contact))
        contacts = contacts_result.scalars().all()
        if not contacts:
            print("No contacts found. Run seed_contacts.py first.")
            await engine.dispose()
            return

        added = 0
        for rule_def in SEED_RULES:
            agency_substr = rule_def["contact_agency"]

            if rule_def.get("match_all"):
                # Create a rule for EVERY contact matching the substring.
                # This ensures each municipality/subwatershed contact gets its own
                # rule so jurisdiction_id filtering returns the correct local contact.
                # Only match contacts whose jurisdiction_id starts with the expected
                # prefix (e.g. "muni_" for municipality rules) to avoid false matches
                # like "Public Works" matching county-level MCPWO contacts.
                jtype = rule_def["jurisdiction_type"]
                prefix_map = {"municipality": "muni_", "subwatershed": "ws_"}
                prefix = prefix_map.get(jtype)
                matches = [
                    c
                    for c in contacts
                    if agency_substr in c.agency and (prefix is None or c.jurisdiction_id.startswith(prefix))
                ]
            else:
                match = next((c for c in contacts if agency_substr in c.agency), None)
                matches = [match] if match else []

            if not matches:
                print(f"  WARNING: No contact matching '{agency_substr}', skipping rule")
                continue

            for match in matches:
                rule = Rule(
                    jurisdiction_type=rule_def["jurisdiction_type"],
                    material=rule_def.get("material"),
                    size_threshold=rule_def.get("size_threshold"),
                    contact_id=match.id,
                    required=rule_def["required"],
                    deadline=rule_def["deadline"],
                    priority=rule_def["priority"],
                    legal_citation=rule_def.get("legal_citation"),
                )
                session.add(rule)
                print(
                    f"  [{rule_def['priority']:3d}] {rule_def['jurisdiction_type']}"
                    f" / {rule_def.get('material', 'any')} -> {match.agency}"
                )
                added += 1

        await session.commit()
        print(f"\nSeeded {added} rules")

    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
