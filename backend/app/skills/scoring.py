from collections import defaultdict

def parse_int(s):
    try:
        f = float(s)
    except (TypeError, ValueError):
        return None
    return int(f) if f.is_integer() else None

def grade(questions, answers, numeric, marking):
    mcq_ok, mcq_bad = marking.get("mcq", [1, 0])
    num_ok, num_bad = marking.get("numeric", [1, 0])
    marks = max_marks = 0.0
    correct = wrong = skipped = 0
    rows = []
    subj = defaultdict(lambda: {"marks": 0.0, "max": 0.0, "right": 0, "total": 0})
    topic = defaultdict(lambda: [0, 0])
    for q in questions:
        is_num = q.qtype == "numeric"
        ok_m, bad_m = (num_ok, num_bad) if is_num else (mcq_ok, mcq_bad)
        idx = txt = None
        attempted = is_correct = False
        if is_num:
            val = parse_int((numeric.get(q.id) or "").strip())
            if val is not None:
                attempted, txt = True, str(val)
                is_correct = val == q.numeric_answer
        else:
            c = answers.get(q.id)
            if c is not None and 0 <= c < len(q.options):
                attempted, idx = True, c
                is_correct = c == q.answer_index
        delta = ok_m if is_correct else (bad_m if attempted else 0)
        marks += delta
        max_marks += ok_m
        if is_correct:
            correct += 1
        elif attempted:
            wrong += 1
        else:
            skipped += 1
        topic[q.topic][1] += 1
        topic[q.topic][0] += is_correct
        if q.subject:
            s = subj[q.subject]
            s["marks"] += delta; s["max"] += ok_m; s["total"] += 1; s["right"] += is_correct
        rows.append({"q": q, "idx": idx, "txt": txt, "attempted": attempted, "is_correct": is_correct})
    return {"marks": marks, "max_marks": max_marks, "correct": correct, "wrong": wrong,
            "skipped": skipped, "by_subject": dict(subj), "by_topic": dict(topic), "rows": rows}

def weak_topics(topic_stats: dict, threshold=0.6, min_seen=3):
    out = []
    for topic, (right, total) in topic_stats.items():
        if total >= min_seen and right / total < threshold:
            out.append({"topic": topic, "accuracy": round(right / total, 2)})
    return sorted(out, key=lambda x: x["accuracy"])

def time_stats(rows, times):
    items = [{"question_id": r["q"].id, "subject": r["q"].subject,
              "seconds": times.get(r["q"].id, 0),
              "attempted": r["attempted"], "is_correct": r["is_correct"]} for r in rows]
    total = sum(i["seconds"] for i in items)
    by_subject = defaultdict(int)
    for i in items:
        if i["subject"]:
            by_subject[i["subject"]] += i["seconds"]
    slowest = sorted(items, key=lambda i: i["seconds"], reverse=True)[:5]
    return {"total_seconds": total,
            "average_seconds": round(total / len(items)) if items else 0,
            "by_subject": dict(by_subject),
            "slowest": [i for i in slowest if i["seconds"] > 0]}