from collections import defaultdict

def score_attempt(questions, chosen: dict[int, int]):
    correct, per_topic = 0, defaultdict(lambda: [0, 0])  # topic -> [right, total]
    for q in questions:
        ok = chosen.get(q.id) == q.answer_index
        correct += ok
        per_topic[q.topic][1] += 1
        per_topic[q.topic][0] += ok
    return correct, len(questions), dict(per_topic)

def weak_topics(topic_stats: dict[str, list[int]], threshold=0.6, min_seen=3):
    out = []
    for topic, (right, total) in topic_stats.items():
        if total >= min_seen and right / total < threshold:
            out.append({"topic": topic, "accuracy": round(right / total, 2)})
    return sorted(out, key=lambda x: x["accuracy"])