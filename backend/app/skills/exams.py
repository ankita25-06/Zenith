EXAMS = {
    "jee_main": {
        "label": "JEE Main (Paper 1)",
        "duration_min": 180,
        "marking": {"mcq": [4, -1], "numeric": [4, -1]},
        "sections": [
            {"subject": "Physics", "mcq": 20, "numeric": 5},
            {"subject": "Chemistry", "mcq": 20, "numeric": 5},
            {"subject": "Mathematics", "mcq": 20, "numeric": 5},
        ],
        "level": "JEE Main level, Class 11-12 syllabus, moderate to difficult",
        "note": "Based on the 2026 pattern: 75 questions in 3 hours, +4 / -1 for MCQs and for numerical (whole-number) answers.",
    },
    "neet": {
        "label": "NEET UG",
        "duration_min": 180,
        "marking": {"mcq": [4, -1], "numeric": [4, -1]},
        "sections": [
            {"subject": "Physics", "mcq": 45, "numeric": 0},
            {"subject": "Chemistry", "mcq": 45, "numeric": 0},
            {"subject": "Botany", "mcq": 45, "numeric": 0},
            {"subject": "Zoology", "mcq": 45, "numeric": 0},
        ],
        "level": "NEET UG level, NCERT Class 11-12 based, single correct answer",
        "note": "Based on the 2026 pattern: 180 compulsory MCQs in 3 hours, +4 / -1.",
    },
}

CHAPTERS = {
    "Physics": [
        "Units and measurements", "Kinematics", "Laws of motion", "Work, energy and power",
        "Rotational motion", "Gravitation", "Properties of solids and fluids", "Thermodynamics",
        "Kinetic theory of gases", "Oscillations and waves", "Electrostatics", "Current electricity",
        "Moving charges and magnetism", "Magnetism and matter", "Electromagnetic induction and AC",
        "Electromagnetic waves", "Ray optics", "Wave optics", "Dual nature of matter and radiation",
        "Atoms and nuclei", "Semiconductor electronics",
    ],
    "Chemistry": [
        "Some basic concepts of chemistry", "Atomic structure", "Chemical bonding",
        "Chemical thermodynamics", "Solutions", "Chemical and ionic equilibrium",
        "Redox reactions and electrochemistry", "Chemical kinetics", "Periodic table and periodicity",
        "p-block elements", "d- and f-block elements", "Coordination compounds",
        "General organic chemistry", "Hydrocarbons", "Haloalkanes and haloarenes",
        "Alcohols, phenols and ethers", "Aldehydes, ketones and carboxylic acids", "Amines",
        "Biomolecules", "Polymers and everyday chemistry",
    ],
    "Mathematics": [
        "Sets, relations and functions", "Complex numbers and quadratic equations",
        "Matrices and determinants", "Permutations and combinations", "Binomial theorem",
        "Sequences and series", "Limits, continuity and differentiability", "Applications of derivatives",
        "Integral calculus", "Differential equations", "Straight lines and circles", "Conic sections",
        "Three-dimensional geometry", "Vector algebra", "Probability", "Statistics", "Trigonometry",
    ],
    "Botany": [
        "The living world", "Biological classification", "Plant kingdom", "Morphology of flowering plants",
        "Anatomy of flowering plants", "Cell: the unit of life", "Cell cycle and cell division",
        "Transport in plants", "Mineral nutrition", "Photosynthesis", "Respiration in plants",
        "Plant growth and development", "Sexual reproduction in flowering plants",
        "Principles of inheritance and variation", "Molecular basis of inheritance",
        "Organisms and populations", "Ecosystem", "Biodiversity and conservation",
        "Microbes in human welfare", "Biotechnology: principles and applications",
    ],
    "Zoology": [
        "Animal kingdom", "Structural organisation in animals", "Biomolecules", "Digestion and absorption",
        "Breathing and exchange of gases", "Body fluids and circulation", "Excretory products and elimination",
        "Locomotion and movement", "Neural control and coordination", "Chemical coordination and integration",
        "Human reproduction", "Reproductive health", "Evolution", "Human health and disease",
        "Strategies for enhancement in food production", "Biotechnology and its applications",
    ],
}

def _scale(n: int, size: str) -> int:
    return n if size == "full" or n == 0 else max(1, round(n / 3))

def exam_totals(key: str, size: str = "full") -> dict:
    ex = EXAMS[key]
    sections = [{"subject": s["subject"], "mcq": _scale(s["mcq"], size), "numeric": _scale(s["numeric"], size)}
                for s in ex["sections"]]
    total = sum(s["mcq"] + s["numeric"] for s in sections)
    full_total = sum(s["mcq"] + s["numeric"] for s in ex["sections"])
    minutes = ex["duration_min"] if size == "full" else max(10, round(ex["duration_min"] * total / full_total))
    return {"questions": total, "minutes": minutes, "sections": sections}