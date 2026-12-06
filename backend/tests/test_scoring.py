from types import SimpleNamespace as NS
from app.skills.scoring import grade

MARKING = {"mcq": [4, -1], "numeric": [4, -1]}

def q(qid, qtype="mcq", ans=0, num=None):
    return NS(id=qid, qtype=qtype, options=["a", "b", "c", "d"] if qtype == "mcq" else [],
              answer_index=ans if qtype == "mcq" else None, numeric_answer=num,
              topic="t", subject="Physics")

def test_negative_marking_and_skips():
    qs = [q(1, ans=0), q(2, ans=1), q(3, ans=2), q(4, "numeric", num=7)]
    g = grade(qs, {1: 0, 2: 3}, {4: "7"}, MARKING)    # right, wrong, skipped, right
    assert (g["correct"], g["wrong"], g["skipped"]) == (2, 1, 1)
    assert g["marks"] == 7 and g["max_marks"] == 16

def test_decimal_numeric_answer_counts_as_not_attempted():
    g = grade([q(1, "numeric", num=7)], {}, {1: "7.5"}, MARKING)
    assert g["skipped"] == 1 and g["marks"] == 0